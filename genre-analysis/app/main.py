"""Kafka-driven MTG-Jamendo audio analysis service."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import subprocess
import time
import urllib.parse
import urllib.request
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

import boto3
import numpy as np
import onnxruntime as ort
from aiokafka import AIOKafkaConsumer, AIOKafkaProducer
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL", "INFO"),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("music-lab-genre-analysis")

KAFKA_BROKERS = [
    broker.strip()
    for broker in os.environ.get("KAFKA_BROKERS", "localhost:9092").split(",")
    if broker.strip()
] or ["localhost:9092"]
KAFKA_GROUP_ID = os.environ.get("KAFKA_GROUP_ID", "music-lab-genre-analysis")
CONCURRENT_JOBS = max(1, int(os.environ.get("ANALYSIS_CONCURRENCY", "1")))

ANALYSIS_JOBS_TOPIC = "music.analysis.jobs"
ANALYSIS_PROGRESS_TOPIC = "music.analysis.progress"
ANALYSIS_COMPLETED_TOPIC = "music.analysis.completed"
ANALYSIS_FAILED_TOPIC = "music.analysis.failed"

S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "http://localhost:9000")
S3_REGION = os.environ.get("S3_REGION", "us-east-1")
S3_ACCESS_KEY = os.environ.get("S3_ACCESS_KEY", "minioadmin")
S3_SECRET_KEY = os.environ.get("S3_SECRET_KEY", "minioadmin")
S3_BUCKET = os.environ.get("S3_BUCKET", "music-lab")

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:3000").rstrip("/")
INTERNAL_SERVICE_TOKEN = os.environ.get("INTERNAL_SERVICE_TOKEN", "")

MODELS_DIR = Path(os.environ.get("MODELS_DIR", "/models"))
MODEL_DIRECTORY = MODELS_DIR / "mtg-jamendo"
EXTRACTOR_PATH = MODEL_DIRECTORY / "feature-extractor/discogs-effnet-bsdynamic-1.onnx"
HEAD_PATH = MODEL_DIRECTORY / "classification-head/mtg_jamendo_genre-discogs-effnet-1.onnx"
CLASS_METADATA_PATH = (
    MODEL_DIRECTORY / "classification-head/mtg_jamendo_genre-discogs-effnet-1.json"
)


class AnalysisCancelled(Exception):
    """Raised when a running analysis job has been cancelled or paused."""


def slaney_mel(hz: float) -> float:
    return hz / (200 / 3) if hz < 1000 else 15 + float(np.log(hz / 1000) / (np.log(6.4) / 27))


def slaney_mel_to_hz(mel: float) -> float:
    return mel * (200 / 3) if mel < 15 else 1000 * float(np.exp((np.log(6.4) / 27) * (mel - 15)))


def create_mel_filters() -> list[np.ndarray]:
    max_mel = slaney_mel(8000)
    points = [slaney_mel_to_hz(max_mel * i / 97) for i in range(98)]
    filters: list[np.ndarray] = []
    for band in range(96):
        left, center, right = points[band : band + 3]
        weights = np.zeros(257, dtype=np.float64)
        for bin_index in range(257):
            hz = bin_index * 16000 / 512
            triangle = (
                (hz - left) / (center - left)
                if hz < center
                else (right - hz) / (right - center)
            )
            weights[bin_index] = max(0.0, triangle) * (2 / (right - left))
        filters.append(weights)
    return filters


MEL_FILTERS = create_mel_filters()


def decode_audio(input_path: Path, should_cancel) -> np.ndarray:
    process = subprocess.Popen(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(input_path),
            "-t",
            "600",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-f",
            "s16le",
            "-y",
            "-",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    while True:
        if should_cancel():
            process.kill()
            process.communicate()
            raise AnalysisCancelled()
        try:
            stdout, stderr = process.communicate(timeout=0.5)
            break
        except subprocess.TimeoutExpired:
            continue
    if process.returncode != 0:
        raise RuntimeError(
            f"Audio decoding failed: {stderr.decode(errors='replace')}"
        )
    pcm = np.frombuffer(stdout, dtype="<i2")
    if pcm.size < 2:
        raise RuntimeError("Decoded audio contains no PCM samples")
    return pcm.astype(np.float32) / 32768


def mel_frames(samples: np.ndarray) -> list[np.ndarray]:
    frame_count = int(np.ceil(samples.size / 256))
    if frame_count == 0:
        return []
    offsets = np.arange(-256, 256)
    centers = np.arange(frame_count) * 256
    sample_indices = centers[:, None] + offsets[None, :]
    valid = (sample_indices >= 0) & (sample_indices < samples.size)
    safe_indices = np.clip(sample_indices, 0, samples.size - 1)
    frames = np.where(valid, samples[safe_indices], 0)
    window = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(512) / 511)
    frames = frames.astype(np.float64) * window
    spectra = np.fft.rfft(frames, axis=1)
    power = spectra.real**2 + spectra.imag**2
    mel_filters = np.stack(MEL_FILTERS)
    mel = np.log10(10000 * (power @ mel_filters.T) + 1)
    return [mel[index].astype(np.float32) for index in range(frame_count)]


class GenreAnalyzer:
    def __init__(self) -> None:
        metadata = json.loads(CLASS_METADATA_PATH.read_text())
        self.classes = metadata.get("classes")
        if not isinstance(self.classes, list) or len(self.classes) != 87:
            raise RuntimeError("MTG-Jamendo metadata must contain exactly 87 classes")
        session_options = ort.SessionOptions()
        session_options.graph_optimization_level = (
            ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        )
        session_options.intra_op_num_threads = 2
        session_options.inter_op_num_threads = 1
        self.extractor = ort.InferenceSession(
            str(EXTRACTOR_PATH),
            sess_options=session_options,
            providers=["CPUExecutionProvider"],
        )
        self.head = ort.InferenceSession(
            str(HEAD_PATH),
            sess_options=session_options,
            providers=["CPUExecutionProvider"],
        )
        self.extractor_input = self.extractor.get_inputs()[0].name
        embedding_outputs = [output.name for output in self.extractor.get_outputs()]
        self.embedding_output = next(
            (name for name in embedding_outputs if ":1" in name),
            embedding_outputs[1] if len(embedding_outputs) > 1 else embedding_outputs[0],
        )
        self.head_input = self.head.get_inputs()[0].name
        self.head_output = self.head.get_outputs()[0].name

    def analyze(
        self, audio_path: Path, publish_progress, should_cancel
    ) -> tuple[list[dict], dict]:
        def check_cancelled() -> None:
            if should_cancel():
                raise AnalysisCancelled()

        check_cancelled()
        publish_progress(30, "Decoding audio to 16 kHz mono")
        samples = decode_audio(audio_path, should_cancel)
        check_cancelled()
        frames = mel_frames(samples)
        if len(frames) < 128:
            raise RuntimeError("Audio is too short for the 128-frame Discogs-EffNet input")
        publish_progress(38, f"Preparing mel frames {len(frames)}/{len(frames)}")
        check_cancelled()

        patch_starts = list(range(0, len(frames) - 128 + 1, 62))
        embeddings_chunks: list[np.ndarray] = []
        extraction_chunk_size = 8
        for chunk_start in range(0, len(patch_starts), extraction_chunk_size):
            check_cancelled()
            chunk_starts = patch_starts[
                chunk_start : chunk_start + extraction_chunk_size
            ]
            features = np.stack(
                [np.stack(frames[start : start + 128]) for start in chunk_starts]
            ).astype(np.float32)
            extractor_outputs = self.extractor.run(
                [self.embedding_output],
                {self.extractor_input: features},
            )
            raw = np.asarray(extractor_outputs[0], dtype=np.float32)
            embeddings_chunks.append(raw[:, -1280:])
            completed = min(chunk_start + len(chunk_starts), len(patch_starts))
            percent = 60 + int(completed / len(patch_starts) * 17)
            publish_progress(
                percent,
                f"Extracting embeddings {completed}/{len(patch_starts)}",
            )

        check_cancelled()
        raw = np.concatenate(embeddings_chunks, axis=0)
        if raw.ndim != 2 or raw.shape[0] != len(patch_starts) or raw.shape[1] < 1280:
            raise RuntimeError(
                f"EffNet embedding output has shape {raw.shape}; expected "
                f"[{len(patch_starts)}, 1280]"
            )
        embeddings = raw[:, -1280:]
        predictions_chunks: list[np.ndarray] = []
        classification_chunk_size = 8
        for chunk_start in range(0, len(embeddings), classification_chunk_size):
            check_cancelled()
            chunk = embeddings[
                chunk_start : chunk_start + classification_chunk_size
            ]
            head_outputs = self.head.run(
                [self.head_output],
                {self.head_input: chunk.astype(np.float32)},
            )
            predictions_chunks.append(
                np.asarray(head_outputs[0], dtype=np.float32)
            )
            completed = min(chunk_start + len(chunk), len(embeddings))
            percent = 77 + int(completed / len(embeddings) * 17)
            publish_progress(
                percent,
                f"Classifying genre windows {completed}/{len(embeddings)}",
            )

        check_cancelled()
        predictions = np.concatenate(predictions_chunks, axis=0)
        if predictions.shape != (len(patch_starts), 87):
            raise RuntimeError(
                f"Genre head returned shape {predictions.shape}; "
                f"expected [{len(patch_starts)}, 87]"
            )
        publish_progress(95, "Ranking 87 genre scores")
        scores = predictions.mean(axis=0)

        ranked = sorted(
            ({ "genre": genre, "probability": float(score) } for genre, score in zip(self.classes, scores)),
            key=lambda item: item["probability"],
            reverse=True,
        )[:15]
        return ranked, {"genres": ranked}


class KafkaRuntime:
    def __init__(self) -> None:
        self.producer: AIOKafkaProducer | None = None
        self.tasks: list[asyncio.Task] = []
        self.genre_analyzer = GenreAnalyzer()
        self.s3 = boto3.client(
            "s3",
            endpoint_url=S3_ENDPOINT,
            region_name=S3_REGION,
            aws_access_key_id=S3_ACCESS_KEY,
            aws_secret_access_key=S3_SECRET_KEY,
        )
        self.paused = False
        self.resume_event = asyncio.Event()
        self.resume_event.set()
        self.active_jobs: dict[tuple[str, str], asyncio.Event] = {}
        self.cancelled_keys: set[tuple[str, str | None]] = set()

    async def start(self) -> None:
        self.tasks.append(asyncio.create_task(self._ensure_producer()))
        for worker_id in range(CONCURRENT_JOBS):
            self.tasks.append(asyncio.create_task(self._consume_loop(worker_id)))

    async def stop(self) -> None:
        for task in self.tasks:
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)
        if self.producer is not None:
            await self.producer.stop()

    def pause(self) -> None:
        self.paused = True
        self.resume_event.clear()
        for cancellation in list(self.active_jobs.values()):
            cancellation.set()

    def resume(self) -> None:
        self.paused = False
        self.resume_event.set()

    def cancel(self, track_id: str, run_id: str | None = None) -> None:
        matched = False
        for (active_track, active_run), cancellation in list(self.active_jobs.items()):
            if active_track == track_id and (run_id is None or active_run == run_id):
                cancellation.set()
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
            {"type": "genre", "trackId": track_id, "runId": run_id}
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

    async def _ensure_producer(self) -> None:
        while True:
            try:
                producer = AIOKafkaProducer(
                    bootstrap_servers=KAFKA_BROKERS,
                    acks="all",
                    enable_idempotence=True,
                )
                await producer.start()
                self.producer = producer
                logger.info("Kafka producer connected to %s", KAFKA_BROKERS)
                return
            except asyncio.CancelledError:
                raise
            except Exception as error:
                logger.error("Could not connect Kafka producer: %s", error)
                await asyncio.sleep(5)

    async def publish(self, topic: str, key: str, payload: dict) -> None:
        if self.producer is None:
            logger.warning("Kafka producer is not ready; dropping event on %s", topic)
            return
        await self.producer.send_and_wait(
            topic,
            key=key.encode(),
            value=json.dumps(payload).encode(),
        )

    async def _consume_loop(self, worker_id: int) -> None:
        while True:
            while self.producer is None:
                await asyncio.sleep(0.5)
            consumer = AIOKafkaConsumer(
                ANALYSIS_JOBS_TOPIC,
                bootstrap_servers=KAFKA_BROKERS,
                group_id=KAFKA_GROUP_ID,
                enable_auto_commit=False,
                auto_offset_reset="earliest",
            )
            try:
                await consumer.start()
                logger.info("Genre analysis consumer %s listening for jobs", worker_id)
                async for message in consumer:
                    while self.paused:
                        await self.resume_event.wait()
                    await self._handle_message(message)
                    await consumer.commit()
            except asyncio.CancelledError:
                raise
            except Exception as error:
                logger.error("Genre analysis consumer %s failed: %s", worker_id, error)
                await asyncio.sleep(5)
            finally:
                await consumer.stop()

    async def _handle_message(self, message) -> None:
        track_id = None
        try:
            job = json.loads(message.value)
            track_id = str(job["trackId"])
            deezer_id = str(job["deezerId"])
            s3_key = str(job["s3Key"])
            run_id = str(job["runId"])
        except Exception as error:
            logger.error("Ignoring invalid analysis job: %s", error)
            return

        if self._consume_skip(track_id, run_id):
            logger.info("Skipping cancelled genre analysis %s (%s)", track_id, run_id)
            return
        if not await asyncio.to_thread(self._verify_state, track_id, run_id):
            logger.info("Skipping stale genre analysis %s (%s)", track_id, run_id)
            return

        key = (track_id, run_id)
        cancellation = asyncio.Event()
        self.active_jobs[key] = cancellation
        if self._consume_skip(track_id, run_id):
            self.active_jobs.pop(key, None)
            logger.info("Skipping cancelled genre analysis %s (%s)", track_id, run_id)
            return

        started_at = time.monotonic()
        temp_path = Path("/tmp") / f"music-lab-analysis-{uuid.uuid4().hex}.audio"
        try:
            await self.publish(
                ANALYSIS_PROGRESS_TOPIC,
                track_id,
                {
                    "trackId": track_id,
                    "deezerId": deezer_id,
                    "runId": run_id,
                    "percent": 1,
                    "stage": "Downloading audio from storage",
                },
            )
            await asyncio.to_thread(self._download_s3, s3_key, temp_path)
            if cancellation.is_set():
                raise AnalysisCancelled()

            event_loop = asyncio.get_running_loop()

            def publish_progress(percent: int, stage: str) -> None:
                if cancellation.is_set():
                    return
                event_loop.call_soon_threadsafe(
                    asyncio.create_task,
                    self.publish(
                        ANALYSIS_PROGRESS_TOPIC,
                        track_id,
                        {
                            "trackId": track_id,
                            "deezerId": deezer_id,
                            "runId": run_id,
                            "percent": percent,
                            "stage": stage,
                        },
                    ),
                )

            genres, payload = await asyncio.to_thread(
                self.genre_analyzer.analyze,
                temp_path,
                publish_progress,
                cancellation.is_set,
            )
            if cancellation.is_set():
                raise AnalysisCancelled()
            await self.publish(
                ANALYSIS_COMPLETED_TOPIC,
                track_id,
                {
                    "trackId": track_id,
                    "deezerId": deezer_id,
                    "runId": run_id,
                    "genres": genres,
                    "payload": payload,
                    "processingTimeMs": int((time.monotonic() - started_at) * 1000),
                },
            )
        except AnalysisCancelled:
            logger.info("Genre analysis cancelled for %s (%s)", track_id, run_id)
        except Exception as error:
            if cancellation.is_set():
                logger.info("Genre analysis cancelled for %s (%s)", track_id, run_id)
                return
            logger.error("Analysis %s failed: %s", track_id, error)
            await self.publish(
                ANALYSIS_FAILED_TOPIC,
                track_id,
                {
                    "trackId": track_id,
                    "deezerId": deezer_id,
                    "runId": run_id,
                    "error": str(error),
                },
            )
        finally:
            self.active_jobs.pop(key, None)
            temp_path.unlink(missing_ok=True)

    def _download_s3(self, s3_key: str, output_path: Path) -> None:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        self.s3.download_file(S3_BUCKET, s3_key, str(output_path))


runtime = KafkaRuntime()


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
