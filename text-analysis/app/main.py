"""Demucs + whisper.cpp text-analysis Kafka service."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import signal
import subprocess
import time
import urllib.parse
import urllib.request
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

import boto3
from aiokafka import AIOKafkaConsumer
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))
logger = logging.getLogger("music-lab-text-analysis")

KAFKA_BROKERS = [b.strip() for b in os.environ.get("KAFKA_BROKERS", "localhost:9092").split(",") if b.strip()] or ["localhost:9092"]
KAFKA_GROUP_ID = os.environ.get("KAFKA_GROUP_ID", "music-lab-text-analysis")
S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "http://localhost:9000")
S3_REGION = os.environ.get("S3_REGION", "us-east-1")
S3_ACCESS_KEY = os.environ.get("S3_ACCESS_KEY", "minioadmin")
S3_SECRET_KEY = os.environ.get("S3_SECRET_KEY", "minioadmin")
S3_BUCKET = os.environ.get("S3_BUCKET", "music-lab")
BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:3000").rstrip("/")
CALLBACK_URL = os.environ.get("BACKEND_CALLBACK_URL", "http://localhost:3000/internal/text-analysis/status")
INTERNAL_SERVICE_TOKEN = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "/models/ggml-large-v3-turbo-q5_0.bin")
WHISPER_THREADS = os.environ.get("WHISPER_THREADS", "4")
TEXT_ANALYSIS_JOBS_TOPIC = "music.text-analysis.jobs"


class AnalysisCancelled(Exception):
    """Raised when a running text analysis job has been cancelled or paused."""


def callback(
    track_id: str,
    status: str,
    run_id: str,
    s3_key: str | None = None,
    error: str | None = None,
    processing_time_ms: int | None = None,
    progress: int | None = None,
    stage: str | None = None,
) -> None:
    payload = {"trackId": track_id, "status": status, "runId": run_id}
    if s3_key:
        payload["s3Key"] = s3_key
    if error:
        payload["error"] = error
    if processing_time_ms is not None:
        payload["processingTimeMs"] = processing_time_ms
    if progress is not None:
        payload["progress"] = progress
    if stage:
        payload["stage"] = stage
    request = urllib.request.Request(
        CALLBACK_URL,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "x-internal-token": INTERNAL_SERVICE_TOKEN},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        if response.status >= 400:
            raise RuntimeError(f"Backend callback failed with HTTP {response.status}")


def timestamp_seconds(value: str | None) -> float:
    if not value:
        return 0.0
    match = re.match(r"(?:(\d+):)?(\d+):(\d+)[,.](\d+)", value)
    if not match:
        return 0.0
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2))
    seconds = int(match.group(3))
    fraction = int(match.group(4).ljust(3, "0")[:3])
    return hours * 3600 + minutes * 60 + seconds + fraction / 1000


def clean_word(text: str) -> str:
    word = text.strip()
    if not word or word.startswith("[_") or re.fullmatch(r"\[[^\]]+\]", word):
        return ""
    return word


def normalize_whisper(document: dict) -> dict:
    transcription = document.get("transcription")
    if not isinstance(transcription, list):
        transcription = document.get("segments", [])
    lines = []
    all_words = []
    text_parts = []
    for segment in transcription:
        ts = segment.get("timestamps") or {}
        start = timestamp_seconds(ts.get("from"))
        end = timestamp_seconds(ts.get("to"))
        words = []
        tokens = segment.get("tokens")
        if isinstance(tokens, list):
            for token in tokens:
                word = clean_word(str(token.get("text", "")))
                if not word:
                    continue
                token_ts = token.get("timestamps") or {}
                word_start = timestamp_seconds(token_ts.get("from"))
                word_end = timestamp_seconds(token_ts.get("to"))
                normalized = {"word": word, "start": word_start, "end": word_end}
                words.append(normalized)
                all_words.append(normalized)
        line_text = segment.get("text", "").strip() or " ".join(word["word"] for word in words)
        text_parts.append(line_text)
        lines.append({"text": line_text, "start": start, "end": end, "words": words})
    return {"text": "\n".join(text_parts).strip(), "lines": lines, "words": all_words}


def kill_process(process: subprocess.Popen) -> None:
    try:
        os.killpg(os.getpgid(process.pid), signal.SIGKILL)
    except (ProcessLookupError, PermissionError, OSError):
        try:
            process.kill()
        except OSError:
            pass


def run_command(
    command: list[str],
    cancel_event: asyncio.Event,
    register_process,
) -> tuple[int, str, str]:
    process = subprocess.Popen(
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        start_new_session=True,
    )
    register_process(process)
    try:
        while True:
            if cancel_event.is_set():
                kill_process(process)
                process.communicate()
                raise AnalysisCancelled()
            try:
                stdout, stderr = process.communicate(timeout=0.5)
                return process.returncode, stdout or "", stderr or ""
            except subprocess.TimeoutExpired:
                continue
    finally:
        if process.poll() is None:
            kill_process(process)
            process.communicate()


class TextAnalysisRuntime:
    def __init__(self) -> None:
        self.s3 = boto3.client(
            "s3",
            endpoint_url=S3_ENDPOINT,
            region_name=S3_REGION,
            aws_access_key_id=S3_ACCESS_KEY,
            aws_secret_access_key=S3_SECRET_KEY,
        )
        self.tasks: list[asyncio.Task] = []
        self.paused = False
        self.resume_event = asyncio.Event()
        self.resume_event.set()
        self.active_jobs: dict[tuple[str, str], dict] = {}
        self.cancelled_keys: set[tuple[str, str | None]] = set()

    async def start(self) -> None:
        self.tasks.append(asyncio.create_task(self.consume()))

    async def stop(self) -> None:
        for task in self.tasks:
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)

    def pause(self) -> None:
        self.paused = True
        self.resume_event.clear()
        for job in list(self.active_jobs.values()):
            job["event"].set()
            for process in list(job["processes"]):
                kill_process(process)

    def resume(self) -> None:
        self.paused = False
        self.resume_event.set()

    def cancel(self, track_id: str, run_id: str | None = None) -> None:
        matched = False
        for (active_track, active_run), job in list(self.active_jobs.items()):
            if active_track == track_id and (run_id is None or active_run == run_id):
                job["event"].set()
                for process in list(job["processes"]):
                    kill_process(process)
                matched = True
        if not matched:
            if len(self.cancelled_keys) > 1000:
                self.cancelled_keys.clear()
            self.cancelled_keys.add((track_id, run_id))

    def _consume_skip(self, track_id: str, run_id: str) -> bool:
        key = (track_id, run_id)
        if (
            self.paused
            or key in self.cancelled_keys
            or (track_id, None) in self.cancelled_keys
        ):
            self.cancelled_keys.discard(key)
            self.cancelled_keys.discard((track_id, None))
            return True
        return False

    def _verify_state(self, track_id: str, run_id: str) -> bool:
        query = urllib.parse.urlencode(
            {"type": "text", "trackId": track_id, "runId": run_id}
        )
        request = urllib.request.Request(
            f"{BACKEND_URL}/internal/analysis-state?{query}",
            headers={"x-internal-token": INTERNAL_SERVICE_TOKEN},
        )
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                payload = json.loads(response.read())
            return bool(payload.get("shouldRun"))
        except Exception as error:  # Backend outage should not block analysis.
            logger.warning(
                "Could not verify analysis state for %s: %s", track_id, error
            )
            return True

    async def consume(self) -> None:
        consumer = AIOKafkaConsumer(
            TEXT_ANALYSIS_JOBS_TOPIC,
            bootstrap_servers=KAFKA_BROKERS,
            group_id=KAFKA_GROUP_ID,
            enable_auto_commit=False,
            auto_offset_reset="earliest",
        )
        await consumer.start()
        try:
            async for message in consumer:
                while self.paused:
                    await self.resume_event.wait()
                await self.handle(json.loads(message.value))
                await consumer.commit()
        finally:
            await consumer.stop()

    async def handle(self, job: dict) -> None:
        track_id = str(job["trackId"])
        deezer_id = str(job["deezerId"])
        s3_key = str(job["s3Key"])
        run_id = str(job.get("runId", ""))
        if not run_id:
            logger.error("Ignoring text analysis job without runId for %s", track_id)
            return
        if self._consume_skip(track_id, run_id):
            logger.info("Skipping cancelled text analysis %s (%s)", track_id, run_id)
            return
        if not await asyncio.to_thread(self._verify_state, track_id, run_id):
            logger.info("Skipping stale text analysis %s (%s)", track_id, run_id)
            return

        key = (track_id, run_id)
        cancel_event = asyncio.Event()
        job_state = {"event": cancel_event, "processes": []}
        self.active_jobs[key] = job_state
        if self._consume_skip(track_id, run_id):
            self.active_jobs.pop(key, None)
            logger.info("Skipping cancelled text analysis %s (%s)", track_id, run_id)
            return

        started = time.monotonic()
        work = Path("/tmp") / f"lyrics-{uuid.uuid4().hex}"
        work.mkdir(parents=True)

        def check_cancelled() -> None:
            if cancel_event.is_set():
                raise AnalysisCancelled()

        def register_process(process: subprocess.Popen) -> None:
            job_state["processes"].append(process)

        source = work / "source.audio"
        try:
            await asyncio.to_thread(
                callback, track_id, "RUNNING", run_id, None, None, None, 5, "Downloading audio"
            )
            await asyncio.to_thread(self.download, s3_key, source)
            check_cancelled()
            await asyncio.to_thread(
                callback, track_id, "RUNNING", run_id, None, None, None, 20, "Separating vocals"
            )
            vocals = await asyncio.to_thread(
                self.separate_vocals, source, work, cancel_event, register_process
            )
            check_cancelled()
            await asyncio.to_thread(
                callback, track_id, "RUNNING", run_id, None, None, None, 70, "Recognizing text"
            )
            whisper_json = await asyncio.to_thread(
                self.transcribe, vocals, work, cancel_event, register_process
            )
            check_cancelled()
            await asyncio.to_thread(
                callback, track_id, "RUNNING", run_id, None, None, None, 95, "Preparing result"
            )
            document = normalize_whisper(json.loads(whisper_json.read_text()))
            document["trackId"] = track_id
            document["deezerId"] = deezer_id
            result_key = f"text-analysis/{deezer_id}/{track_id}.json"
            await asyncio.to_thread(
                self.s3.put_object,
                Bucket=S3_BUCKET,
                Key=result_key,
                Body=json.dumps(document, ensure_ascii=False).encode(),
                ContentType="application/json",
            )
            check_cancelled()
            elapsed = int((time.monotonic() - started) * 1000)
            await asyncio.to_thread(
                callback, track_id, "COMPLETED", run_id, result_key, None, elapsed, 100, "Completed"
            )
        except AnalysisCancelled:
            logger.info("Text analysis cancelled for %s (%s)", track_id, run_id)
        except Exception as error:
            if cancel_event.is_set():
                logger.info("Text analysis cancelled for %s (%s)", track_id, run_id)
                return
            logger.exception("Lyrics transcription failed for %s", track_id)
            await asyncio.to_thread(callback, track_id, "FAILED", run_id, None, str(error))
        finally:
            self.active_jobs.pop(key, None)
            subprocess.run(["rm", "-rf", str(work)], check=False)

    def download(self, key: str, output: Path) -> None:
        self.s3.download_file(S3_BUCKET, key, str(output))

    def separate_vocals(
        self,
        source: Path,
        work: Path,
        cancel_event: asyncio.Event,
        register_process,
    ) -> Path:
        output = work / "demucs"
        returncode, _, stderr = run_command(
            [
                "python",
                "-m",
                "demucs",
                "--two-stems=vocals",
                "-n",
                "htdemucs",
                "-o",
                str(output),
                str(source),
            ],
            cancel_event,
            register_process,
        )
        if returncode != 0:
            raise RuntimeError(
                f"Demucs failed with exit code {returncode}: {(stderr or '')[-2000:]}"
            )
        vocals = list(output.rglob("vocals.wav"))
        if not vocals:
            raise RuntimeError("Demucs did not produce isolated vocals")
        return vocals[0]

    def transcribe(
        self,
        vocals: Path,
        work: Path,
        cancel_event: asyncio.Event,
        register_process,
    ) -> Path:
        output_base = work / "whisper"
        returncode, stdout, stderr = run_command(
            [
                "/opt/whisper.cpp/build/bin/whisper-cli",
                "--model", WHISPER_MODEL,
                "--file", str(vocals),
                "--output-json-full",
                "--output-file", str(output_base),
                "--threads", WHISPER_THREADS,
            ],
            cancel_event,
            register_process,
        )
        if returncode != 0:
            details = (stderr or stdout or "").strip()
            raise RuntimeError(
                f"whisper.cpp failed with exit code {returncode}: {details[-2000:]}"
            )
        candidates = [
            Path(str(output_base) + ".json"),
            output_base.with_suffix(".json"),
            *work.rglob("*.json"),
        ]
        for candidate in candidates:
            if candidate.exists():
                return candidate
        produced = ", ".join(str(path) for path in work.rglob("*"))
        raise RuntimeError(
            f"whisper.cpp did not produce JSON output; work files: {produced}"
        )


runtime = TextAnalysisRuntime()


class CancelRequest(BaseModel):
    trackId: str
    runId: str | None = None


def require_internal_token(token: str | None) -> None:
    if INTERNAL_SERVICE_TOKEN and token != INTERNAL_SERVICE_TOKEN:
        raise HTTPException(status_code=401, detail="Unauthorized")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await runtime.start()
    yield
    await runtime.stop()


app = FastAPI(lifespan=lifespan)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@app.post("/internal/control/pause")
async def pause_analysis(
    x_internal_token: str | None = Header(default=None),
) -> dict:
    require_internal_token(x_internal_token)
    runtime.pause()
    return {"status": "ok", "paused": True}


@app.post("/internal/control/resume")
async def resume_analysis(
    x_internal_token: str | None = Header(default=None),
) -> dict:
    require_internal_token(x_internal_token)
    runtime.resume()
    return {"status": "ok", "paused": False}


@app.post("/internal/control/cancel")
async def cancel_analysis(
    body: CancelRequest,
    x_internal_token: str | None = Header(default=None),
) -> dict:
    require_internal_token(x_internal_token)
    runtime.cancel(body.trackId, body.runId)
    return {"status": "ok"}


@app.get("/internal/control/status")
async def control_status(
    x_internal_token: str | None = Header(default=None),
) -> dict:
    require_internal_token(x_internal_token)
    return {
        "paused": runtime.paused,
        "active": [
            {"trackId": track_id, "runId": run_id}
            for track_id, run_id in runtime.active_jobs
        ],
    }
