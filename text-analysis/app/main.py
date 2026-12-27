"""faster-whisper text-analysis Kafka service."""

from __future__ import annotations

import asyncio
import json
import logging
import os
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

from app.lyrics import build_lyrics_document, resolve_language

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
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "/models/whisper-large-v3-turbo")
WHISPER_THREADS = max(1, int(os.environ.get("WHISPER_THREADS", "4")))
WHISPER_COMPUTE_TYPE = os.environ.get("WHISPER_COMPUTE_TYPE", "int8")
WHISPER_BEAM_SIZE = max(1, int(os.environ.get("WHISPER_BEAM_SIZE", "1")))
WHISPER_LANGUAGE = resolve_language(os.environ.get("WHISPER_LANGUAGE", "auto"))
WHISPER_VAD_FILTER = os.environ.get("WHISPER_VAD_FILTER", "true").strip().lower() not in {
    "0",
    "false",
    "no",
    "off",
}
WHISPER_VAD_MIN_SILENCE_MS = max(
    0, int(os.environ.get("WHISPER_VAD_MIN_SILENCE_MS", "500"))
)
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
        self._model = None

    def get_model(self):
        if self._model is None:
            from faster_whisper import WhisperModel

            logger.info(
                "Loading Whisper model %s (%s, %d threads)",
                WHISPER_MODEL,
                WHISPER_COMPUTE_TYPE,
                WHISPER_THREADS,
            )
            self._model = WhisperModel(
                WHISPER_MODEL,
                device="cpu",
                compute_type=WHISPER_COMPUTE_TYPE,
                cpu_threads=WHISPER_THREADS,
            )
        return self._model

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

    def resume(self) -> None:
        self.paused = False
        self.resume_event.set()

    def cancel(self, track_id: str, run_id: str | None = None) -> None:
        matched = False
        for (active_track, active_run), job in list(self.active_jobs.items()):
            if active_track == track_id and (run_id is None or active_run == run_id):
                job["event"].set()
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
        self.active_jobs[key] = {"event": cancel_event}
        if self._consume_skip(track_id, run_id):
            self.active_jobs.pop(key, None)
            logger.info("Skipping cancelled text analysis %s (%s)", track_id, run_id)
            return

        started = time.monotonic()
        work = Path("/tmp") / f"lyrics-{uuid.uuid4().hex}"
        work.mkdir(parents=True)
        suffix = Path(s3_key).suffix or ".audio"
        source = work / f"source{suffix}"

        def check_cancelled() -> None:
            if cancel_event.is_set():
                raise AnalysisCancelled()

        try:
            await asyncio.to_thread(
                callback, track_id, "RUNNING", run_id, None, None, None, 5, "Downloading audio"
            )
            await asyncio.to_thread(self.download, s3_key, source)
            check_cancelled()
            await asyncio.to_thread(
                callback, track_id, "RUNNING", run_id, None, None, None, 20, "Recognizing text"
            )
            document = await asyncio.to_thread(
                self.transcribe,
                source,
                track_id,
                run_id,
                cancel_event,
            )
            check_cancelled()
            await asyncio.to_thread(
                callback, track_id, "RUNNING", run_id, None, None, None, 95, "Preparing result"
            )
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
            await asyncio.to_thread(self._remove_work_dir, work)

    @staticmethod
    def _remove_work_dir(work: Path) -> None:
        import shutil

        shutil.rmtree(work, ignore_errors=True)

    def download(self, key: str, output: Path) -> None:
        self.s3.download_file(S3_BUCKET, key, str(output))

    def transcribe(
        self,
        source: Path,
        track_id: str,
        run_id: str,
        cancel_event: asyncio.Event,
    ) -> dict:
        model = self.get_model()
        segments, info = model.transcribe(
            str(source),
            language=WHISPER_LANGUAGE,
            task="transcribe",
            beam_size=WHISPER_BEAM_SIZE,
            vad_filter=WHISPER_VAD_FILTER,
            vad_parameters={"min_silence_duration_ms": WHISPER_VAD_MIN_SILENCE_MS},
            condition_on_previous_text=False,
            word_timestamps=False,
        )
        duration = max(float(getattr(info, "duration", 0) or 0), 0.0)
        lines: list[dict] = []
        last_progress = 20
        for segment in segments:
            if cancel_event.is_set():
                raise AnalysisCancelled()
            lines.append(
                {
                    "text": segment.text,
                    "start": segment.start,
                    "end": segment.end,
                }
            )
            if duration > 0:
                progress = 20 + int(75 * min(1.0, max(0.0, float(segment.end)) / duration))
                progress = max(last_progress, min(progress, 94))
                if progress - last_progress >= 5:
                    last_progress = progress
                    callback(
                        track_id,
                        "RUNNING",
                        run_id,
                        None,
                        None,
                        None,
                        progress,
                        "Recognizing text",
                    )
        return build_lyrics_document(lines, language=getattr(info, "language", None))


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
