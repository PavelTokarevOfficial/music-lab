# Track processing pipeline (Kafka)

## Purpose and scope

Process favorite tracks in the background without blocking HTTP requests:

1. Download audio through the internal yt-dlp service.
2. Upload the downloaded MP3 to S3.
3. Run the MTG-Jamendo Genre neural network.
4. Run text transcription after genre analysis.
5. Report download and analysis progress to the frontend over WebSockets.

Kafka decouples each stage and provides a durable queue when load exceeds the
number of downloader or analyzer service instances.

## Current behavior

- Adding a favorite track creates or updates a `FavoriteTrack` row with
  `status = QUEUED` and publishes a job to `music.download.jobs`.
- The Python track-downloader service consumes download jobs with consumer group
  `music-lab-track-downloader`. Each worker searches YouTube, downloads the first
  result as MP3 with yt-dlp, and publishes:
  - `music.download.progress` with the exact yt-dlp percentage,
  - `music.download.completed` with the shared-volume filename and size,
  - `music.download.failed` with the error message.
- The NestJS API consumes download events, uploads the MP3 from the shared
  volume to S3 under `tracks/<deezerId>/<filename>`, updates `FavoriteTrack`,
  and publishes a job to `music.analysis.jobs`.
- A separate Python genre-analysis service service (`genre-analysis/app/main.py`) consumes analysis
  jobs with consumer group `music-lab-genre-analysis`, downloads the audio from S3,
  runs the bundled MTG-Jamendo ONNX runtime, and publishes
  `music.analysis.progress`, `music.analysis.completed`, or
  `music.analysis.failed`.
- Analysis results are stored directly on `FavoriteTrack` (`genres`,
  `analysisPayload`, `processingTimeMs`). The old
  `AnalysisResult`, `AnalysisJob`, and `StoredFile` tables were removed.
- After successful genre analysis, the API publishes `music.text-analysis.jobs`.
  The `text-analysis` service downloads the same S3 audio, isolates vocals with
  Demucs, transcribes with whisper.cpp's Whisper Large-v3-Turbo Q5_0 model,
  uploads a word/timestamp JSON document to S3, and reports status and S3 key
  to the API callback `POST /internal/lyrics/status`.
- Public track API responses expose `lyricsStatus`, `lyricsS3Key`,
  `lyricsError`, and `publicLyricsUrl`.
- The API broadcasts `music-updated` (full favorites snapshot with queue stats)
  and `track-progress` (single track progress) over the Socket.IO namespace
  `/updates`.
- Analysis reaches `100%` after genre ranking, and API startup reconciles
  `ANALYZING` tracks that already have a stored genre/payload result to
  `COMPLETED` so stale 95% states cannot remain stuck.
- `100%` progress is a pre-completion stage: API does not use it to leave
  `ANALYZING`; `COMPLETED` is established by the completion event (or result
  reconciliation), avoiding topic-order races.
- Analysis progress updates use an atomic status guard: stale progress cannot
  overwrite `COMPLETED`, and tracks with already stored genres/payload are
  reconciled to `COMPLETED` even if progress and completion events arrive out of
  order.
- The frontend shows per-track processing using the shadcn-vue `Trace` component:
  queue, download, analysis, and ready stages. Supplemental status descriptions
  are omitted; active download and analysis stages include progress in the stage
  title. The active Trace stage is highlighted only through violet text and icon
  color. The number of processed and remaining tracks and retry action for failed
  tracks are also shown.
- On API startup, queued tracks are re-enqueued, downloaded tracks without
  analysis are sent to the analyzer, and stale `DOWNLOADING`/`ANALYZING` rows
  (older than `STALE_JOB_MS`, default 15 minutes) are re-queued.

## Track statuses

| Status | Meaning |
| --- | --- |
| `QUEUED` | Waiting for a downloader worker |
| `DOWNLOADING` | yt-dlp is downloading; `downloadProgress` is 0–100 |
| `DOWNLOADED` | MP3 is in S3; waiting for the analyzer |
| `ANALYZING` | Neural analysis is running; `analysisProgress` and `analysisStage` are updated |
| `COMPLETED` | Analysis result is stored on the track |
| `FAILED` | Download or analysis failed; error is stored and retry is available |

## Kafka topics

| Topic | Producer | Consumer |
| --- | --- | --- |
| `music.download.jobs` | NestJS API | Downloader workers |
| `music.download.progress` | Downloader | NestJS API |
| `music.download.completed` | Downloader | NestJS API |
| `music.download.failed` | Downloader | NestJS API |
| `music.analysis.jobs` | NestJS API | Python genre-analysis service |
| `music.analysis.progress` | Python genre-analysis service | NestJS API |
| `music.analysis.completed` | Python genre-analysis service | NestJS API |
| `music.analysis.failed` | Python genre-analysis service | NestJS API |
| `music.text-analysis.jobs` | NestJS API |Python text-analysis |

Messages are keyed by `trackId` so events for one track stay ordered inside a
partition. Python consumers commit manually after a handler completes.

## API contract

- `POST /music/favorites/tracks` saves the favorite immediately and enqueues
  background processing. Re-adding an in-progress or completed track does not
  restart it; re-adding a failed track retries it.
- `POST /music/favorites/tracks/:deezerId/retry` re-enqueues a failed or
  incomplete track. Tracks that already have `s3Key` go directly to analysis.
- `GET /music/favorites` returns `{ artists, tracks, queue }`, where every track
  includes processing status and progress fields and `queue` contains counts by
  status.
- `GET /music/artists/:deezerId` returns `{ artist, tracks, topTracks, queue }`.
- WebSocket `/updates`:
  - client emits `subscribe-music` to receive the latest `music-updated` snapshot;
  - server emits `music-updated` with `{ artists, tracks, queue }`;
  - server emits `track-progress` with the updated public track row.

## Implementation

- Kafka client, topics, and event types:
  `back/src/infrastructure/kafka/kafka.service.ts`,
  `back/src/infrastructure/kafka/kafka.topics.ts`,
  `back/src/infrastructure/kafka/kafka.module.ts`
- Download/analysis event handling and recovery:
  `back/src/modules/music/track-processing.service.ts`
- Favorite library, queue stats, and WebSocket publishing:
  `back/src/modules/music/music-library.service.ts`
- Favorite API and Deezer integration:
  `back/src/modules/music/music.service.ts`,
  `back/src/modules/music/music.controller.ts`
- Python genre-analysis service entry point and Kafka consumer:
  `genre-analysis/app/main.py`
- Demucs/whisper.cpp lyrics entry point and Kafka consumer:
  `text-analysis/app/main.py`
- Bundled neural runtime graphs and metadata:
  `genre-analysis/models/mtg-jamendo`
- Downloader Kafka consumer and yt-dlp progress parser:
  `track-downloader/app/main.py`
- Frontend progress UI and realtime composable:
  `front/src/shared/lib/music-realtime.ts`,
  `front/src/widgets/music/ui/TrackStatus.vue`,
  `front/src/widgets/music/ui/FavoriteTracksWidget.vue`,
  `front/src/widgets/music/ui/ArtistDetailWidget.vue`
- Prisma model:
  `back/prisma/schema.prisma` (`FavoriteTrack`, `TrackProcessingStatus`)

## Validation

```bash
cd back
npm run prisma:generate
npm test
npm run build

cd ../front
npm run build

cd ..
docker compose up --build
```

Manual:

1. Add a favorite track on `/music/tracks`.
2. Verify `DOWNLOADING` progress updates through the WebSocket.
3. Verify the MP3 appears in S3 and the track moves to `ANALYZING`.
4. Verify analysis progress and genre badges appear.
5. Stop the analyzer container while adding several tracks and confirm the
   tracks stay queued and are processed after it restarts.

## Configuration

- API: `KAFKA_BROKERS` (default `localhost:9092`),
  `KAFKA_ENABLED` (`false` disables Kafka, also disabled when `NODE_ENV=test`),
  `STALE_JOB_MS` (default `900000`).
- Consumer groups: API consumers use `API_KAFKA_GROUP_ID` plus the topic name
  (default base `music-lab-api`, for example
  `music-lab-api-music.download.completed`); separate groups keep mixed-topic
  subscriptions out of one Kafka consumer group. Python genre-analysis service
  `KAFKA_GROUP_ID` defaults to `music-lab-genre-analysis`.
- Python genre-analysis service concurrency: `ANALYSIS_CONCURRENCY` (default `1`);
  `MODELS_DIR` defaults to `/app/models` in the analyzer image.
- Downloader: `KAFKA_BROKERS`, `KAFKA_GROUP_ID` (default
  `music-lab-track-downloader`), `MAX_CONCURRENT_DOWNLOADS`, `DOWNLOADS_DIR`,
  `YTDLP_TIMEOUT_SECONDS`, `TEMP_MAX_AGE_SECONDS`.

## Known limitations

- WebSocket broadcasts are process-local; running multiple API replicas would
  require a Socket.IO adapter (for example Redis) to fan out events to every
  client.
- Kafka delivery is at-least-once. A crash after a download but before commit
  can create a duplicate shared-volume file; the API keeps the latest completed
  upload.
- Failed jobs are marked `FAILED` and require the user to press retry; there is
  no automatic exponential backoff retry topic.
- Authentication and per-user ownership are not configured.
- The manual audio upload and `POST /analysis` endpoints were removed together
  with the old Music Lab page.
