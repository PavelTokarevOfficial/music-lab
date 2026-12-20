"""yt-dlp audio download service."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import threading
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

DOWNLOADS_DIR = Path(os.environ.get("DOWNLOADS_DIR", "/data/downloads"))
TMP_DIR = DOWNLOADS_DIR / ".tmp"
TEMP_MAX_AGE_SECONDS = int(os.environ.get("TEMP_MAX_AGE_SECONDS", "3600"))
YTDLP_TIMEOUT_SECONDS = int(os.environ.get("YTDLP_TIMEOUT_SECONDS", "300"))
MAX_CONCURRENT_DOWNLOADS = max(1, int(os.environ.get("MAX_CONCURRENT_DOWNLOADS", "2")))

DOWNLOAD_SEMAPHORE = threading.Semaphore(MAX_CONCURRENT_DOWNLOADS)
VIDEO_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{11}$")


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


class DownloadResult(BaseModel):
    id: str
    title: str
    artist: str
    filename: str
    size_bytes: int


app = FastAPI(title="music-lab yt-dlp downloader")


def cleanup_stale_temp_files() -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    now = time.time()
    for entry in TMP_DIR.iterdir():
        if entry.is_file() and now - entry.stat().st_mtime > TEMP_MAX_AGE_SECONDS:
            entry.unlink(missing_ok=True)


@app.on_event("startup")
async def startup() -> None:
    DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)
    cleanup_stale_temp_files()


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@app.post("/search", response_model=SearchResponse)
def search(request: SearchRequest) -> SearchResponse:
    title = request.title.strip()
    artist = request.artist.strip()
    if not title or not artist:
        raise HTTPException(status_code=422, detail="Title and artist are required")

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
        raise HTTPException(status_code=504, detail="yt-dlp search timed out") from error
    except OSError as error:
        raise HTTPException(status_code=502, detail=f"Could not start yt-dlp: {error}") from error

    if completed.returncode != 0:
        detail = (completed.stderr or completed.stdout or "yt-dlp search failed").strip()
        raise HTTPException(status_code=502, detail=detail[-1000:])

    try:
        payload = json.loads(completed.stdout)
    except json.JSONDecodeError as error:
        raise HTTPException(status_code=502, detail="yt-dlp returned invalid search data") from error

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
    return SearchResponse(results=results)


def safe_filename(value: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._ -]+", "_", value).strip(" .")
    return cleaned[:180] or "track"


@app.post("/download", response_model=DownloadResult)
def download(request: DownloadRequest) -> DownloadResult:
    if not VIDEO_ID_PATTERN.fullmatch(request.id):
        raise HTTPException(status_code=422, detail="Invalid YouTube video identifier")

    title = request.title.strip()
    artist = request.artist.strip()
    if not title or not artist:
        raise HTTPException(status_code=422, detail="Title and artist are required")

    DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    cleanup_stale_temp_files()
    work_dir = TMP_DIR / uuid.uuid4().hex
    work_dir.mkdir(parents=True)

    if not DOWNLOAD_SEMAPHORE.acquire(timeout=YTDLP_TIMEOUT_SECONDS):
        shutil.rmtree(work_dir, ignore_errors=True)
        raise HTTPException(status_code=429, detail="Too many concurrent downloads")

    try:
        url = f"https://www.youtube.com/watch?v={request.id}"
        output_template = str(work_dir / "%(id)s.%(ext)s")
        command = [
            "yt-dlp",
            "--no-playlist",
            "--no-warnings",
            "--socket-timeout",
            "20",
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
            completed = subprocess.run(
                command,
                capture_output=True,
                text=True,
                timeout=YTDLP_TIMEOUT_SECONDS,
                check=False,
            )
        except subprocess.TimeoutExpired as error:
            raise HTTPException(status_code=504, detail="yt-dlp download timed out") from error
        except OSError as error:
            raise HTTPException(status_code=502, detail=f"Could not start yt-dlp: {error}") from error

        if completed.returncode != 0:
            detail = (completed.stderr or completed.stdout or "yt-dlp download failed").strip()
            raise HTTPException(status_code=502, detail=detail[-1000:])

        candidates = list(work_dir.glob("*.mp3"))
        if not candidates:
            raise HTTPException(status_code=502, detail="yt-dlp did not create an MP3 file")
        downloaded = max(candidates, key=lambda path: path.stat().st_mtime)
        if downloaded.stat().st_size == 0:
            raise HTTPException(status_code=502, detail="Downloaded MP3 is empty")

        filename = f"{safe_filename(artist)} - {safe_filename(title)}.mp3"
        final_path = DOWNLOADS_DIR / filename
        counter = 2
        while final_path.exists():
            final_path = DOWNLOADS_DIR / f"{safe_filename(artist)} - {safe_filename(title)} ({counter}).mp3"
            counter += 1
        shutil.move(str(downloaded), str(final_path))
        return DownloadResult(
            id=request.id,
            title=title,
            artist=artist,
            filename=final_path.name,
            size_bytes=final_path.stat().st_size,
        )
    finally:
        DOWNLOAD_SEMAPHORE.release()
        shutil.rmtree(work_dir, ignore_errors=True)
