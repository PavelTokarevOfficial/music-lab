# Downloads (yt-dlp)

## Purpose

Search for and download audio-only tracks by title and artist through an internal
Python yt-dlp service. Downloaded MP3 files are stored in the Docker volume shared
with NestJS.

## Current behavior

- The internal `downloader` service exposes search and download endpoints only on
  the Docker network.
- Search uses yt-dlp's YouTube search and returns at most five results with
  `id`, `title`, `artist`, and `duration`.
- Download accepts a selected result identifier and creates MP3 audio using
  yt-dlp and FFmpeg. Video streams are not saved.
- Shared volume files are stored at `/data/downloads`.
- Temporary download directories are cleaned on startup and when older than the
  configured maximum age.
- Concurrent downloads are limited by `MAX_CONCURRENT_DOWNLOADS`.

## Backend implementation

- Python service: `downloader/app/main.py`, `downloader/Dockerfile`
- NestJS module: `back/src/modules/downloads`
- Downloader environment:
  - `DOWNLOADS_DIR=/data/downloads`
  - `YTDLP_TIMEOUT_SECONDS` (default `300`)
  - `TEMP_MAX_AGE_SECONDS` (default `3600`)
  - `MAX_CONCURRENT_DOWNLOADS` (default `2`)

## API contract

- Internal `POST /search`: `{ title, artist }` → `{ results: [{ id, title, artist, duration }] }`.
- Internal `POST /download`: `{ id, title, artist }` → `{ id, title, artist, filename, size_bytes }`.
- NestJS `POST /downloads/search`: `{ title, artist }` → Python search response.
- NestJS `POST /downloads`: `{ title, artist }` searches internally and downloads
  the first result.
- NestJS `GET /downloads`: lists shared-volume files.

## Known limitations

- Source availability and yt-dlp restrictions can change upstream.
- Search/download behavior depends on YouTube extraction availability.
- Only one search result is selected automatically by the NestJS compatibility
  endpoint; clients can use `/downloads/search` and the Python download contract
  to select explicitly.
