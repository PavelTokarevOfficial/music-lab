# Downloads (yt-dlp)

## Purpose

Search for and download audio-only tracks by title and artist through an internal
Python yt-dlp service. Downloaded MP3 files are stored in the Docker volume shared
with NestJS and then uploaded to S3 by the backend.

## Current behavior

- The internal `downloader` service exposes search and download HTTP endpoints
  only on the Docker network.
- The primary download path is Kafka: the downloader consumes
  `music.download.jobs` with consumer group `music-lab-track-downloader`.
- For each job, the downloader searches YouTube for `artist - title`, selects
  the first result, downloads the best audio stream, converts it to MP3 with
  FFmpeg, and stores it at `/data/downloads`.
- yt-dlp progress is streamed with `--newline --progress-template` and parsed
  into exact percentages. Progress is published to `music.download.progress`
  with `trackId`, `deezerId`, `percent`, downloaded/total bytes, speed, and ETA.
- A download job publishes an initial `0` progress event before YouTube search,
  so it leaves the queued status even when search or extraction takes time.
- Successful downloads publish `music.download.completed` with the filename and
  size. Failures publish `music.download.failed` with the error message.
- Kafka messages are keyed by `trackId`, and each downloader worker commits its
  consumer offset manually after finishing the job.
- Concurrent downloads are limited by `MAX_CONCURRENT_DOWNLOADS`; extra jobs
  stay in Kafka instead of failing the request.
- Shared volume files are stored at `/data/downloads`.
- Failed downloads are marked `downloadError`/`FAILED` and retried manually
  from the failed download retry icon in the track detail processing trace or
  directly from the failed download status icon in compact track rows (Home
  chart favorites, Медиатека tracks, and track detail album lists).
- Temporary download directories are cleaned on startup and when older than the
  configured maximum age.
- The HTTP `/search` endpoint remains available for explicit search requests.
  The HTTP `/download` endpoint remains for direct API callers, but the favorite
  track pipeline uses Kafka.

## Backend implementation

- Python service: `track-downloader/app/main.py`, `track-downloader/Dockerfile`
- NestJS module: `back/src/modules/downloads`
- Track processing consumer: `back/src/modules/music/track-processing.service.ts`
- Downloader environment:
  - `DOWNLOADS_DIR=/data/downloads`
  - `YTDLP_TIMEOUT_SECONDS` (default `300`)
  - `TEMP_MAX_AGE_SECONDS` (default `3600`)
  - `MAX_CONCURRENT_DOWNLOADS` (default `2`)
  - `KAFKA_BROKERS` (default `localhost:9092`, Docker `kafka:9092`)
  - `KAFKA_GROUP_ID` (default `music-lab-track-downloader`)

## API contract

- Internal `POST /search`: `{ title, artist }` → `{ results: [{ id, title, artist, duration }] }`.
- Internal `POST /download`: `{ id, title, artist }` → `{ id, title, artist, filename, size_bytes }`.
- NestJS `POST /downloads/search`: `{ title, artist }` → Python search response.
- NestJS `POST /downloads`: `{ title, artist }` searches internally and downloads
  the first result synchronously (legacy compatibility endpoint).
- NestJS `GET /downloads`: lists shared-volume files.
- Kafka `music.download.jobs`: `{ trackId, deezerId, title, artist }`.
- Kafka `music.download.progress`: `{ trackId, deezerId, percent, downloadedBytes?, totalBytes?, speed?, eta? }`.
- Kafka `music.download.completed`: `{ trackId, deezerId, title, artist, filename, sizeBytes }`.
- Kafka `music.download.failed`: `{ trackId, deezerId, error }`.

## Known limitations

- Source availability and yt-dlp restrictions can change upstream.
- Search/download behavior depends on YouTube extraction availability.
- The first search result is selected automatically for Kafka jobs.
- Failed Kafka jobs are published as failures and require a manual retry from
  the UI.
- The NestJS compatibility `POST /downloads` endpoint remains synchronous and
  does not report progress over WebSockets.
