# Track processing pipeline (Kafka)

## Purpose and scope

Process favorite tracks in the background without blocking HTTP requests:

1. Download audio through the internal yt-dlp service.
2. Upload the downloaded MP3 to S3.
3. Run the MTG-Jamendo Genre neural network, text transcription, and vector
   representation (Discogs-EffNet averaged embedding) as independent analyses
   controlled by feature flags and per-track stop/start controls (vector
   analysis is queued after genre analysis completes).
4. Report download and analysis progress to the frontend over WebSockets.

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
  and evaluates the automatic-start feature flags. Genre and text analysis are
  enqueued independently: when auto genre is disabled, auto text can still
  start after download; when auto text is disabled, the text stage is marked
  `STOPPED` until started manually. Vector analysis is evaluated when genre
  analysis completes: if `auto_start_vector_analysis` is enabled it is enqueued
  then, otherwise its stage is marked `STOPPED`/`Не запущен`.
- A separate Python genre-analysis service (`genre-analysis/app/main.py`) consumes
  `music.analysis.jobs` with consumer group `music-lab-genre-analysis`,
  downloads the audio from S3, runs the bundled MTG-Jamendo ONNX runtime, and
  publishes `music.analysis.progress`, `music.analysis.completed`, or
  `music.analysis.failed`.
- A separate Python vector-analysis service (`vector-analysis/app/main.py`)
  consumes `music.vector-analysis.jobs` with consumer group
  `music-lab-vector-analysis`, downloads the audio from S3, runs the bundled
  Discogs-EffNet extractor, and publishes `music.vector-analysis.progress`,
  `music.vector-analysis.completed`, or `music.vector-analysis.failed`. It
  averages 1280-dimensional embeddings; see
  [vector-analysis.md](./vector-analysis.md).
- Analysis results are stored directly on `FavoriteTrack` (`genres`,
  `analysisPayload`, `processingTimeMs`). The old
  `AnalysisResult`, `AnalysisJob`, and `StoredFile` tables were removed.
- Vector results are stored on the same `Track` row (`vectorAnalysisStatus`,
  `vectorAnalysisProgress`, `vectorAnalysisStage`, `vectorAnalysisError`,
  `vectorAnalysisRunId`, `vectorAnalysisProcessingTimeMs`, `vectorAnalyzedAt`,
  `vectorEmbedding`). Public track responses include the status fields but omit
  the raw `vectorEmbedding`.
- Text analysis jobs use the S3 audio directly and do not depend on genre
  analysis completion. The API also keeps a fallback that publishes
  `music.text-analysis.jobs` after successful genre analysis when text analysis
  has not started and its auto-start flag is enabled.
- The `text-analysis` service downloads the same S3 audio and transcribes it
  directly with `faster-whisper`'s Whisper Large-v3-Turbo CTranslate2 model in
  `int8` mode on CPU (4 threads by default, Silero VAD filtering, automatic
  language detection, and no Demucs vocal separation). It uploads the resulting
  line/timestamp JSON document to S3 and reports status and S3 key to the API
  callback `POST /internal/text-analysis/status`. This keeps the analysis much
  lighter and faster on laptop CPU while avoiding translation to English when
  the track is not in English.
- Public track API responses expose `textAnalysisStatus`, `textAnalysisProgress`,
  `textAnalysisStage`, `textAnalysisError`, `textAnalysisS3Key`,
  `textAnalysisProcessingTimeMs`, `textAnalyzedAt`, and
  `publicTextAnalysisUrl`. `analyzedAt` and `processingTimeMs` store the genre
  analysis completion time and duration; `textAnalyzedAt` and
  `textAnalysisProcessingTimeMs` store the text analysis completion time and
  duration.
- Genre, text, and vector analyses can be stopped, started, and reset per
  track; see [analysis-controls.md](./analysis-controls.md). Stops set the
  corresponding stage to `STOPPED`/`Остановлено`, clear run IDs, and send
  internal cancel requests to the Python workers. Automatic starting for new
  downloads is controlled by feature flags documented in
  [feature-flags.md](./feature-flags.md); vector analysis is auto-enqueued
  when genre analysis completes and `auto_start_vector_analysis` is enabled.
- Each analysis job and event carries a `runId`; the API ignores stale progress,
  completion, failure, and text callback events whose `runId` does not match the
  track's current run ID. Python workers check `GET /internal/analysis-state`
  before starting a job so superseded jobs left in Kafka are skipped.
- The API broadcasts `music-updated` (full favorites snapshot with queue stats)
  and `track-progress` (single track progress) over the Socket.IO namespace
  `/updates`. The frontend keeps one global authenticated subscription in
  `App.vue` that patches the shared Vue Query cache from those events (see
  [request-caching.md](./request-caching.md)).
- The global queue stats block (Всего / Обработано / Осталось plus optional
  breakdown) is shown in the admin `/settings/tracks` section (moved from the
  Медиатека page), loaded from `GET /music/admin/tracks` and computed from all
  shared tracks in PostgreSQL rather than from the currently loaded page.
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
  queue, download, genre analysis, text analysis, vector representation, and
  ready stages. Supplemental status descriptions are omitted; active download and
  analysis stages include progress in the stage title, and only the download
  stage shows a progress bar. Genre, text, and vector analysis stages show round
  icon play, pause, stop (remove process), and retry buttons. The active Trace
  stage is highlighted only through amber text and icon color. The number of
  processed and remaining tracks and the retry icon on a failed download stage
  are also shown. Compact track rows show the same download/genre/text/vector/done
  status icons; failed download and pending/failed analysis icons are clickable
  to retry/start the corresponding work.
- On API startup, queued tracks are re-enqueued, downloaded tracks without
  analysis go through the automatic-start feature flags, stale
  `DOWNLOADING`/`ANALYZING` rows (older than `STALE_JOB_MS`, default 15
  minutes) are re-queued, and stale `QUEUED`/`RUNNING` vector jobs with
  available audio are re-enqueued.

## Track statuses

| Status | Meaning |
| --- | --- |
| `QUEUED` | Waiting for a downloader worker |
| `DOWNLOADING` | yt-dlp is downloading; `downloadProgress` is 0–100 |
| `DOWNLOADED` | MP3 is in S3; waiting for the analyzer |
| `ANALYZING` | Neural analysis is running; `analysisProgress` and `analysisStage` are updated |
| `COMPLETED` | Analysis result is stored on the track |
| `FAILED` | Download or analysis failed; error is stored and retry is available from the failed stage trace |
| `STOPPED` | Audio is downloaded; genre analysis is stopped per track or was not auto-started |

Text (`textAnalysisStatus`) and vector (`vectorAnalysisStatus`) analyses use
their own `NOT_STARTED`, `QUEUED`, `RUNNING`, `COMPLETED`, `FAILED`, and
`STOPPED` string statuses on the same track row, independent of
`TrackProcessingStatus`.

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
| `music.text-analysis.jobs` | NestJS API | Python text-analysis |
| `music.vector-analysis.jobs` | NestJS API | Python vector-analysis service (`music-lab-vector-analysis` consumer group) |
| `music.vector-analysis.progress` | Python vector-analysis service | NestJS API |
| `music.vector-analysis.completed` | Python vector-analysis service | NestJS API |
| `music.vector-analysis.failed` | Python vector-analysis service | NestJS API |

Messages are keyed by `trackId` so events for one track stay ordered inside a
partition. Python consumers commit manually after a handler completes.

## API contract

- `POST /music/favorites/tracks` links the shared track to the authenticated
  user immediately and enqueues background processing only when the track is new
  or failed. Re-adding an in-progress or completed track does not restart it;
  re-adding a failed track retries it. Re-adding a stored
  `DOWNLOADED`/`QUEUED` track applies the current automatic-start flags.
- `POST /music/favorites/tracks/:deezerId/retry` re-enqueues a failed or
  incomplete track. Tracks that already have `s3Key` go directly to analysis.
- Admin global retry/analysis routes for shared tracks (without user-library
  linking) are documented in [analysis-controls.md](./analysis-controls.md);
  the admin all-tracks list endpoint is documented in [music.md](./music.md);
  the vector map is documented in [vector-analysis.md](./vector-analysis.md).
- `GET /music/favorites` returns `{ artists, tracks, queue }`, where every track
  includes processing status and progress fields and `queue` contains counts by
  status (including `stopped` and `remaining`). `queue` is computed from all
  shared track rows for `GET /music/admin/tracks` and from the user's linked
  tracks for favorites; main `COMPLETED` tracks with a `QUEUED`/`RUNNING` text
  or vector analysis are counted in `remaining` rather than `completed`.
- `GET /music/artists/:deezerId` returns
  `{ artist, tracks, topTracks, albums, queue }`.
- WebSocket `/updates`:
  - the client authenticates the Socket.IO handshake with the access token
    (`auth.token`) and joins its personal user room; unauthenticated connections
    are disconnected;
  - client emits `subscribe-music` to receive the latest `music-updated` snapshot
    for its own library;
  - server emits `music-updated` with the user's `{ artists, tracks, playlists, queue }`;
  - server emits `track-progress` with the updated public track row only to users
    who have that track in their library.

## Implementation

- Kafka client, topics, and event types:
  `back/src/infrastructure/kafka/kafka.service.ts`,
  `back/src/infrastructure/kafka/kafka.topics.ts`,
  `back/src/infrastructure/kafka/kafka.module.ts`
- Download/analysis event handling, recovery, and worker control:
  `back/src/modules/music/track-processing.service.ts`
- Vector map projection/similarity:
  `back/src/modules/music/vector-map.ts`, `vector-map.spec.ts`
- Feature flag storage and API:
  `back/src/modules/feature-flags/`,
  `back/prisma/schema.prisma` (`FeatureFlag`), `back/prisma/seed.mjs`
- Internal analysis state and text status callbacks:
  `back/src/modules/music/internal-analysis.controller.ts`,
  `back/src/modules/music/internal-text-analysis.controller.ts`
- Favorite library, queue stats, and WebSocket publishing:
  `back/src/modules/music/music-library.service.ts`
- Favorite API and Deezer integration:
  `back/src/modules/music/music.service.ts`,
  `back/src/modules/music/music.controller.ts`
- Python genre-analysis service entry point and Kafka consumer:
  `genre-analysis/app/main.py`
- Python vector-analysis service entry point, Kafka consumer, and control
  endpoints: `vector-analysis/app/main.py`, `vector-analysis/Dockerfile`
- `faster-whisper` lyrics entry point, Kafka consumer, and document
  normalization: `text-analysis/app/main.py`, `text-analysis/app/lyrics.py`,
  `text-analysis/tests/test_lyrics.py`
- Bundled neural runtime graphs and metadata:
  `genre-analysis/models/mtg-jamendo` (the vector-analysis image bundles the
  Discogs-EffNet extractor from this directory at build time)
- Downloader Kafka consumer and yt-dlp progress parser:
  `track-downloader/app/main.py`
- Frontend API client, realtime cache updates, progress UI, and analysis
  controls:
  `front/src/shared/api/client.ts`,
  `front/src/shared/api/music.ts`,
  `front/src/shared/api/music-realtime.ts`,
  `front/src/shared/api/music-cache.ts`,
  `front/src/shared/api/music-mutations.ts`,
  `front/src/app/App.vue`,
  `front/src/pages/music/model/use-media-library.ts`,
  `front/src/pages/music/model/use-artist-detail.ts`,
  `front/src/pages/music/model/use-track-detail.ts`,
  `front/src/pages/music/model/use-track-status.ts`,
  `front/src/entities/track/model/track-stages.ts`,
  `front/src/entities/track/model/track-stats.ts`,
  `front/src/entities/track/ui/TrackStatus.vue`,
  `front/src/entities/track/ui/TrackStatusIcons.vue`,
  `front/src/entities/track/ui/TrackList.vue`,
  `front/src/entities/track/ui/ChartTrackList.vue`,
  `front/src/entities/track/ui/TrackQueueStats.vue`,
  `front/src/pages/music/ui/Music.vue`,
  `front/src/pages/music/ui/MusicTrack.vue`,
  `front/src/pages/music/ui/MediaArtistPage.vue`,
  `front/src/pages/settings/ui/SettingsAllTracksPage.vue`,
  `front/src/pages/settings/model/use-admin-tracks.ts`,
  `front/src/pages/home/ui/VectorRepresentationPanel.vue`,
  `front/src/pages/home/ui/VectorMapChart.vue`,
  `front/src/pages/home/model/use-vector-map.ts`
- Prisma models:
  `back/prisma/schema.prisma` (`FavoriteTrack`, `TrackProcessingStatus`,
  `FeatureFlag`)

## Validation

```bash
cd back
npm run prisma:generate
npm run prisma:seed
npm test
npm run build

cd ../front
npm run build

cd ..
python3 -m unittest discover -s text-analysis/tests
docker compose up --build
```

Manual:

1. Add a favorite track via search on `/` or `/music`.
2. Verify `DOWNLOADING` progress updates through the WebSocket.
3. Verify the MP3 appears in S3 and the track moves to `ANALYZING`.
4. Verify analysis progress and genre badges appear.
5. Stop the analyzer container while adding several tracks and confirm the
   tracks stay queued and are processed after it restarts.
6. Open `/settings/tracks` as admin and verify «Всего / Обработано / Осталось»
   reflects the global database queue (including active vector/text analyses in
   «Осталось») and updates after retry/delete/search requests.

## Configuration

- API: `KAFKA_BROKERS` (default `localhost:9092`),
  `KAFKA_ENABLED` (`false` disables Kafka, also disabled when `NODE_ENV=test`),
  `STALE_JOB_MS` (default `900000`).
- Consumer groups: API consumers use `API_KAFKA_GROUP_ID` plus the topic name
  (default base `music-lab-api`, for example
  `music-lab-api-music.download.completed`); separate groups keep mixed-topic
  subscriptions out of one Kafka consumer group. Python genre-analysis service
  `KAFKA_GROUP_ID` defaults to `music-lab-genre-analysis`; Python
  vector-analysis service `KAFKA_GROUP_ID` defaults to
  `music-lab-vector-analysis`.
- Python analyzer concurrency: `ANALYSIS_CONCURRENCY` (default `1`) per service;
  `MODELS_DIR` defaults to `/app/models` in the analyzer images.
- Downloader: `KAFKA_BROKERS`, `KAFKA_GROUP_ID` (default
  `music-lab-track-downloader`), `MAX_CONCURRENT_DOWNLOADS`, `DOWNLOADS_DIR`,
  `YTDLP_TIMEOUT_SECONDS`, `TEMP_MAX_AGE_SECONDS`.
- Worker control: API `GENRE_ANALYSIS_URL` (default `http://localhost:8001`),
  `TEXT_ANALYSIS_URL` (default `http://localhost:8002`),
  `VECTOR_ANALYSIS_URL` (default `http://localhost:8003`, Compose
  `http://vector-analysis:8000`), and `INTERNAL_SERVICE_TOKEN`; Python workers
  `BACKEND_URL` (default `http://localhost:3000`) and
  `INTERNAL_SERVICE_TOKEN`.
- Vector worker: runs as the separate `vector-analysis` service with its own
  `ANALYSIS_CONCURRENCY` and Kafka consumer group `KAFKA_GROUP_ID` (default
  `music-lab-vector-analysis`).
- Text worker: `WHISPER_MODEL` (default `/models/whisper-large-v3-turbo`),
  `WHISPER_THREADS` (default `4`), `WHISPER_COMPUTE_TYPE` (default `int8`),
  `WHISPER_BEAM_SIZE` (default `1`), `WHISPER_LANGUAGE` (default `auto`),
  `WHISPER_VAD_FILTER` (default `true`), and
  `WHISPER_VAD_MIN_SILENCE_MS` (default `500`). The Compose service caps CPU at
  4 cores to avoid loading the whole laptop during transcription.

## Known limitations

- WebSocket broadcasts are process-local; running multiple API replicas would
  require a Socket.IO adapter (for example Redis) to fan out events to every
  client.
- Kafka delivery is at-least-once. A crash after a download but before commit
  can create a duplicate shared-volume file; the API keeps the latest completed
  upload.
- Failed jobs are marked `FAILED` and require the user to press retry; there is
  no automatic exponential backoff retry topic.
- Authentication is implemented (see [auth.md](./auth.md)); favorite artists and
  playlists remain shared, while track lists are per-user.
- The manual audio upload and `POST /analysis` endpoints were removed together
  with the old Music Lab page.
