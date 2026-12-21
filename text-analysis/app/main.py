"""Demucs + whisper.cpp text-analysis Kafka service."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import subprocess
import time
import urllib.request
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

import boto3
from aiokafka import AIOKafkaConsumer
from fastapi import FastAPI

logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))
logger = logging.getLogger("music-lab-text-analysis")

KAFKA_BROKERS = [b.strip() for b in os.environ.get("KAFKA_BROKERS", "localhost:9092").split(",") if b.strip()] or ["localhost:9092"]
KAFKA_GROUP_ID = os.environ.get("KAFKA_GROUP_ID", "music-lab-text-analysis")
S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "http://localhost:9000")
S3_REGION = os.environ.get("S3_REGION", "us-east-1")
S3_ACCESS_KEY = os.environ.get("S3_ACCESS_KEY", "minioadmin")
S3_SECRET_KEY = os.environ.get("S3_SECRET_KEY", "minioadmin")
S3_BUCKET = os.environ.get("S3_BUCKET", "music-lab")
CALLBACK_URL = os.environ.get("BACKEND_CALLBACK_URL", "http://localhost:3000/internal/text-analysis/status")
INTERNAL_SERVICE_TOKEN = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "/models/ggml-large-v3-turbo-q5_0.bin")
WHISPER_THREADS = os.environ.get("WHISPER_THREADS", "4")
TEXT_ANALYSIS_JOBS_TOPIC = "music.text-analysis.jobs"


def callback(
    track_id: str,
    status: str,
    s3_key: str | None = None,
    error: str | None = None,
    processing_time_ms: int | None = None,
    progress: int | None = None,
    stage: str | None = None,
) -> None:
    payload = {"trackId": track_id, "status": status}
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

    async def start(self) -> None:
        self.tasks.append(asyncio.create_task(self.consume()))

    async def stop(self) -> None:
        for task in self.tasks:
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)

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
                await self.handle(json.loads(message.value))
                await consumer.commit()
        finally:
            await consumer.stop()

    async def handle(self, job: dict) -> None:
        track_id = str(job["trackId"])
        deezer_id = str(job["deezerId"])
        s3_key = str(job["s3Key"])
        started = time.monotonic()
        work = Path("/tmp") / f"lyrics-{uuid.uuid4().hex}"
        work.mkdir(parents=True)
        source = work / "source.audio"
        try:
            await asyncio.to_thread(
                callback, track_id, "RUNNING", None, None, None, 5, "Downloading audio"
            )
            await asyncio.to_thread(self.download, s3_key, source)
            await asyncio.to_thread(
                callback, track_id, "RUNNING", None, None, None, 20, "Separating vocals"
            )
            vocals = await asyncio.to_thread(self.separate_vocals, source, work)
            await asyncio.to_thread(
                callback, track_id, "RUNNING", None, None, None, 70, "Recognizing text"
            )
            whisper_json = await asyncio.to_thread(self.transcribe, vocals, work)
            await asyncio.to_thread(
                callback, track_id, "RUNNING", None, None, None, 95, "Preparing result"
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
            elapsed = int((time.monotonic() - started) * 1000)
            await asyncio.to_thread(
                callback, track_id, "COMPLETED", result_key, None, elapsed, 100, "Completed"
            )
        except Exception as error:
            logger.exception("Lyrics transcription failed for %s", track_id)
            await asyncio.to_thread(callback, track_id, "FAILED", None, str(error))
        finally:
            subprocess.run(["rm", "-rf", str(work)], check=False)

    def download(self, key: str, output: Path) -> None:
        self.s3.download_file(S3_BUCKET, key, str(output))

    def separate_vocals(self, source: Path, work: Path) -> Path:
        output = work / "demucs"
        subprocess.run(
            ["python", "-m", "demucs", "--two-stems=vocals", "-n", "htdemucs", "-o", str(output), str(source)],
            check=True,
        )
        vocals = list(output.rglob("vocals.wav"))
        if not vocals:
            raise RuntimeError("Demucs did not produce isolated vocals")
        return vocals[0]

    def transcribe(self, vocals: Path, work: Path) -> Path:
        output_base = work / "whisper"
        process = subprocess.run(
            [
                "/opt/whisper.cpp/build/bin/whisper-cli",
                "--model", WHISPER_MODEL,
                "--file", str(vocals),
                "--output-json-full",
                "--output-file", str(output_base),
                "--threads", WHISPER_THREADS,
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            check=False,
        )
        if process.returncode != 0:
            details = (process.stderr or process.stdout or "").strip()
            raise RuntimeError(
                f"whisper.cpp failed with exit code {process.returncode}: {details[-2000:]}"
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


@asynccontextmanager
async def lifespan(app: FastAPI):
    await runtime.start()
    yield
    await runtime.stop()


app = FastAPI(lifespan=lifespan)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}
