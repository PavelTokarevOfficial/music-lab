"""yt-dlp audio download service with Kafka job consumption."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import shutil
import subprocess
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Awaitable, Callable

from aiokafka import AIOKafkaConsumer, AIOKafkaProducer
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL", "INFO"),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("music-lab-track-downloader")

DOWNLOADS_DIR = Path(os.environ.get("DOWNLOADS_DIR", "/data/downloads"))
TMP_DIR = DOWNLOADS_DIR / ".tmp"
TEMP_MAX_AGE_SECONDS = int(os.environ.get("TEMP_MAX_AGE_SECONDS", "3600"))
YTDLP_TIMEOUT_SECONDS = int(os.environ.get("YTDLP_TIMEOUT_SECONDS", "300"))
MAX_CONCURRENT_DOWNLOADS = max(1, int(os.environ.get("MAX_CONCURRENT_DOWNLOADS", "2")))
KAFKA_BROKERS = [
    broker.strip()
    for broker in os.environ.get("KAFKA_BROKERS", "localhost:9092").split(",")
    if broker.strip()
] or ["localhost:9092"]
KAFKA_GROUP_ID = os.environ.get("KAFKA_GROUP_ID", "music-lab-track-downloader")
DOWNLOAD_JOBS_TOPIC = "music.download.jobs"
DOWNLOAD_PROGRESS_TOPIC = "music.download.progress"
DOWNLOAD_COMPLETED_TOPIC = "music.download.completed"
DOWNLOAD_FAILED_TOPIC = "music.download.failed"

DOWNLOAD_SEMAPHORE = asyncio.Semaphore(MAX_CONCURRENT_DOWNLOADS)
VIDEO_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{11}$")
# yt-dlp's --progress-template "download:<template>" selects the download
# progress type and prints only <template>. Accept an optional literal prefix
# too so the parser works with both forms.
TEMPLATE_PROGRESS_RE = re.compile(
    r"(?:download:\s*)?(?P<percent>[^|\n]+)\|(?P<downloaded>[^|\n]*)\|"
    r"(?P<total>[^|\n]*)\|(?P<estimate>[^|\n]*)\|(?P<speed>[^|\n]*)\|"
    r"(?P<eta>[^|\n]*)\s*$"
)
STANDARD_PROGRESS_RE = re.compile(r"\[download\]\s+([\d.]+)%")
ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")


class SearchRequest(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    artist: str = Field(min_length=1, max_length=300)


class SearchResult(BaseModel):
    id: str
    title: str
    artist: str
    duration: int | None = None


class SearchResponse(BaseModel):
    results: list[SearchResult]


class DownloadRequest(BaseModel):
    id: str = Field(min_length=1, max_length=30)
    title: str = Field(min_length=1, max_length=300)
    artist: str = Field(min_length=1, max_length=300)


class DownloadJob(BaseModel):
    trackId: str = Field(min_length=1)
    deezerId: str = Field(min_length=1)
    title: str = Field(min_length=1, max_length=300)
    artist: str = Field(min_length=1, max_length=300)


class DownloadResult(BaseModel):
    id: str
    title: str
    artist: str
    filename: str
    size_bytes: int


class DownloadError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


def cleanup_stale_temp_files() -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    now = time.time()
    for entry in TMP_DIR.iterdir():
        if now - entry.stat().st_mtime <= TEMP_MAX_AGE_SECONDS:
            continue
        if entry.is_dir():
            shutil.rmtree(entry, ignore_errors=True)
        else:
            entry.unlink(missing_ok=True)


def _to_float(value: str | None) -> float | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.upper() in {"N/A", "NONE", "NA"}:
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def parse_progress_line(line: str) -> dict | None:
    line = ANSI_ESCAPE_RE.sub("", line).strip()
    match = TEMPLATE_PROGRESS_RE.search(line)
    if match:
        percent_value = _to_float(match.group("percent").strip().rstrip("%"))
        downloaded = _to_float(match.group("downloaded"))
        total = _to_float(match.group("total"))
        if total is None:
            total = _to_float(match.group("estimate"))
        if percent_value is None and downloaded is not None and total:
            percent_value = downloaded / total * 100
        if percent_value is None:
            return None
        return {
            "percent": max(0.0, min(100.0, percent_value)),
            "downloadedBytes": int(downloaded) if downloaded is not None else None,
            "totalBytes": int(total) if total is not None else None,
            "speed": _to_float(match.group("speed")),
            "eta": _to_float(match.group("eta")),
        }
    standard = STANDARD_PROGRESS_RE.search(line)
    if standard:
        return {"percent": max(0.0, min(100.0, float(standard.group(1))))}
    return None


def safe_filename(value: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._ -]+", "_", value).strip(" .")
    return cleaned[:180] or "track"


async def download_audio(
    video_id: str,
    title: str,
    artist: str,
    on_progress: Callable[[dict], Awaitable[None]] | None = None,
) -> tuple[str, int]:
    if not VIDEO_ID_PATTERN.fullmatch(video_id):
        raise DownloadError("Invalid YouTube video identifier", 422)

    title = title.strip()
    artist = artist.strip()
    if not title or not artist:
        raise DownloadError("Title and artist are required", 422)

    DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    cleanup_stale_temp_files()
    work_dir = TMP_DIR / uuid.uuid4().hex
    work_dir.mkdir(parents=True)

    try:
        await asyncio.wait_for(
            DOWNLOAD_SEMAPHORE.acquire(),
            timeout=YTDLP_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError as error:
        shutil.rmtree(work_dir, ignore_errors=True)
        raise DownloadError("Too many concurrent downloads", 429) from error

    try:
        url = f"https://www.youtube.com/watch?v={video_id}"
        output_template = str(work_dir / "%(id)s.%(ext)s")
        progress_template = (
            "download:%(progress._percent_str)s|%(progress.downloaded_bytes)s|"
            "%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|"
            "%(progress.speed)s|%(progress.eta)s"
        )
        command = [
            "yt-dlp",
            "--no-playlist",
            "--no-warnings",
            "--no-colors",
            "--newline",
            "--socket-timeout",
            "20",
            "--progress-template",
            progress_template,
            "-f",
            "bestaudio/bestaudio*",
            "--extract-audio",
            "--audio-format",
            "mp3",
            "--audio-quality",
            "0",
            "--no-video",
            "-o",
            output_template,
            url,
        ]
        try:
            process = await asyncio.create_subprocess_exec(
                *command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
        except OSError as error:
            raise DownloadError(f"Could not start yt-dlp: {error}") from error

        stderr_chunks: list[str] = []
        last_progress_at = 0.0
        last_percent = -1.0

        async def read_stdout() -> None:
            nonlocal last_progress_at, last_percent
            assert process.stdout is not None
            while True:
                raw_line = await process.stdout.readline()
                if not raw_line:
                    break
                progress = parse_progress_line(raw_line.decode(errors="replace"))
                if not progress or on_progress is None:
                    continue
                now = time.monotonic()
                percent = float(progress["percent"])
                if (
                    percent < last_percent + 1
                    and now - last_progress_at < 1.0
                ):
                    continue
                last_percent = percent
                last_progress_at = now
                await on_progress(progress)

        async def read_stderr() -> None:
            assert process.stderr is not None
            while True:
                chunk = await process.stderr.read(4096)
                if not chunk:
                    break
                stderr_chunks.append(chunk.decode(errors="replace"))

        stdout_task = asyncio.create_task(read_stdout())
        stderr_task = asyncio.create_task(read_stderr())
        try:
            await asyncio.wait_for(process.wait(), timeout=YTDLP_TIMEOUT_SECONDS)
            await asyncio.gather(stdout_task, stderr_task)
        except asyncio.TimeoutError as error:
            process.kill()
            await process.wait()
            stdout_task.cancel()
            stderr_task.cancel()
            await asyncio.gather(stdout_task, stderr_task, return_exceptions=True)
            raise DownloadError("yt-dlp download timed out", 504) from error
        except asyncio.CancelledError:
            if process.returncode is None:
                process.kill()
                await process.wait()
            stdout_task.cancel()
            stderr_task.cancel()
            await asyncio.gather(stdout_task, stderr_task, return_exceptions=True)
            raise
        except Exception:
            if process.returncode is None:
                process.kill()
                await process.wait()
            stdout_task.cancel()
            stderr_task.cancel()
            await asyncio.gather(stdout_task, stderr_task, return_exceptions=True)
            raise

        if process.returncode != 0:
            detail = "".join(stderr_chunks).strip() or "yt-dlp download failed"
            raise DownloadError(detail[-1000:])

        candidates = list(work_dir.glob("*.mp3"))
        if not candidates:
            raise DownloadError("yt-dlp did not create an MP3 file")
        downloaded = max(candidates, key=lambda path: path.stat().st_mtime)
        if downloaded.stat().st_size == 0:
            raise DownloadError("Downloaded MP3 is empty")

        filename = f"{safe_filename(artist)} - {safe_filename(title)}.mp3"
        final_path = DOWNLOADS_DIR / filename
        counter = 2
        while final_path.exists():
            final_path = DOWNLOADS_DIR / (
                f"{safe_filename(artist)} - {safe_filename(title)} ({counter}).mp3"
            )
            counter += 1
        shutil.move(str(downloaded), str(final_path))
        return final_path.name, final_path.stat().st_size
    finally:
        DOWNLOAD_SEMAPHORE.release()
        shutil.rmtree(work_dir, ignore_errors=True)


class KafkaRuntime:
    def __init__(self) -> None:
        self.producer: AIOKafkaProducer | None = None
        self.tasks: list[asyncio.Task] = []

    async def start(self) -> None:
        self.tasks.append(asyncio.create_task(self._ensure_producer()))
        for worker_id in range(MAX_CONCURRENT_DOWNLOADS):
            self.tasks.append(
                asyncio.create_task(self._consume_loop(worker_id))
            )

    async def stop(self) -> None:
        for task in self.tasks:
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)
        self.tasks.clear()
        if self.producer is not None:
            await self.producer.stop()
            self.producer = None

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
            except Exception as error:  # noqa: BLE001
                logger.error("Could not connect Kafka producer: %s", error)
                try:
                    await producer.stop()
                except Exception:  # noqa: BLE001
                    pass
                await asyncio.sleep(5)

    async def publish(self, topic: str, key: str, payload: dict) -> bool:
        if self.producer is None:
            logger.warning("Kafka producer is not ready; dropping event on %s", topic)
            return False
        for attempt in range(3):
            try:
                await self.producer.send_and_wait(
                    topic,
                    key=key.encode(),
                    value=json.dumps(payload).encode(),
                )
                return True
            except Exception as error:  # noqa: BLE001
                logger.error(
                    "Could not publish to %s (attempt %s): %s",
                    topic,
                    attempt + 1,
                    error,
                )
                await asyncio.sleep(1)
        return False

    async def _consume_loop(self, worker_id: int) -> None:
        while True:
            while self.producer is None:
                await asyncio.sleep(0.5)
            consumer = AIOKafkaConsumer(
                DOWNLOAD_JOBS_TOPIC,
                bootstrap_servers=KAFKA_BROKERS,
                group_id=KAFKA_GROUP_ID,
                enable_auto_commit=False,
                auto_offset_reset="earliest",
            )
            try:
                await consumer.start()
                logger.info("Track downloader worker %s listening for jobs", worker_id)
                async for message in consumer:
                    await self._handle_message(message)
                    await consumer.commit()
            except asyncio.CancelledError:
                raise
            except Exception as error:  # noqa: BLE001
                logger.error("Track downloader worker %s failed: %s", worker_id, error)
                await asyncio.sleep(5)
            finally:
                try:
                    await consumer.stop()
                except Exception:  # noqa: BLE001
                    pass

    async def _handle_message(self, message) -> None:
        try:
            job = DownloadJob.model_validate_json(message.value)
        except Exception as error:  # noqa: BLE001
            logger.error("Ignoring invalid download job: %s", error)
            return

        logger.info(
            "Received download job %s (%s - %s)",
            job.trackId,
            job.artist,
            job.title,
        )

        last_published_percent = -1.0
        last_published_at = 0.0

        async def on_progress(progress: dict) -> None:
            nonlocal last_published_percent, last_published_at
            percent = float(progress["percent"])
            now = time.monotonic()
            if (
                percent < last_published_percent + 1
                and now - last_published_at < 1.0
            ):
                return
            last_published_percent = percent
            last_published_at = now
            await self.publish(
                DOWNLOAD_PROGRESS_TOPIC,
                job.trackId,
                {
                    "trackId": job.trackId,
                    "deezerId": job.deezerId,
                    "percent": percent,
                    "downloadedBytes": progress.get("downloadedBytes"),
                    "totalBytes": progress.get("totalBytes"),
                    "speed": progress.get("speed"),
                    "eta": progress.get("eta"),
                },
            )

        try:
            await self.publish(
                DOWNLOAD_PROGRESS_TOPIC,
                job.trackId,
                {
                    "trackId": job.trackId,
                    "deezerId": job.deezerId,
                    "percent": 0,
                },
            )
            logger.info("Searching YouTube for download job %s", job.trackId)
            results = await asyncio.to_thread(search_tracks, job.title, job.artist)
            if not results:
                raise DownloadError("No track found", 404)
            logger.info(
                "Found YouTube result %s for download job %s",
                results[0].id,
                job.trackId,
            )
            selected = results[0]
            logger.info("Starting yt-dlp download for job %s", job.trackId)
            filename, size_bytes = await download_audio(
                selected.id,
                job.title,
                job.artist,
                on_progress,
            )
            logger.info(
                "Downloaded job %s to %s (%s bytes)",
                job.trackId,
                filename,
                size_bytes,
            )
            published = await self.publish(
                DOWNLOAD_COMPLETED_TOPIC,
                job.trackId,
                {
                    "trackId": job.trackId,
                    "deezerId": job.deezerId,
                    "title": job.title,
                    "artist": job.artist,
                    "filename": filename,
                    "sizeBytes": size_bytes,
                },
            )
            if not published:
                raise RuntimeError("Could not publish download completion")
        except Exception as error:  # noqa: BLE001
            logger.error("Download job %s failed: %s", job.trackId, error)
            published = await self.publish(
                DOWNLOAD_FAILED_TOPIC,
                job.trackId,
                {
                    "trackId": job.trackId,
                    "deezerId": job.deezerId,
                    "error": str(error)[-1000:] or "Download failed",
                },
            )
            if not published:
                raise


kafka_runtime = KafkaRuntime()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)
    cleanup_stale_temp_files()
    await kafka_runtime.start()
    try:
        yield
    finally:
        await kafka_runtime.stop()


app = FastAPI(title="music-lab yt-dlp downloader", lifespan=lifespan)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


def search_tracks(title: str, artist: str) -> list[SearchResult]:
    title = title.strip()
    artist = artist.strip()
    if not title or not artist:
        raise DownloadError("Title and artist are required", 422)

    query = f"{artist} - {title}"
    command = [
        "yt-dlp",
        "--dump-single-json",
        "--flat-playlist",
        "--skip-download",
        "--socket-timeout",
        "20",
        f"ytsearch5:{query}",
    ]
    try:
        completed = subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=YTDLP_TIMEOUT_SECONDS,
            check=False,
        )
    except subprocess.TimeoutExpired as error:
        raise DownloadError("yt-dlp search timed out", 504) from error
    except OSError as error:
        raise DownloadError(f"Could not start yt-dlp: {error}", 502) from error

    if completed.returncode != 0:
        detail = (completed.stderr or completed.stdout or "yt-dlp search failed").strip()
        raise DownloadError(detail[-1000:], 502)

    try:
        payload = json.loads(completed.stdout)
    except json.JSONDecodeError as error:
        raise DownloadError("yt-dlp returned invalid search data", 502) from error

    results: list[SearchResult] = []
    for entry in (payload.get("entries") or [])[:5]:
        video_id = entry.get("id")
        if not isinstance(video_id, str) or not VIDEO_ID_PATTERN.fullmatch(video_id):
            continue
        result_title = entry.get("title") or entry.get("fulltitle") or title
        result_artist = entry.get("uploader") or entry.get("channel") or artist
        duration = entry.get("duration")
        results.append(
            SearchResult(
                id=video_id,
                title=str(result_title).strip() or title,
                artist=str(result_artist).strip() or artist,
                duration=int(duration) if isinstance(duration, (int, float)) else None,
            )
        )
    return results


@app.post("/search", response_model=SearchResponse)
def search(request: SearchRequest) -> SearchResponse:
    try:
        return SearchResponse(results=search_tracks(request.title, request.artist))
    except DownloadError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error


@app.post("/download", response_model=DownloadResult)
async def download(request: DownloadRequest) -> DownloadResult:
    try:
        filename, size_bytes = await download_audio(
            request.id,
            request.title,
            request.artist,
        )
    except DownloadError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    return DownloadResult(
        id=request.id,
        title=request.title.strip(),
        artist=request.artist.strip(),
        filename=filename,
        size_bytes=size_bytes,
    )
