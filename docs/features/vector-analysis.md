# Vector representation analysis and map

## Purpose and scope

Compute and store a per-track audio embedding ("vector representation") using
the bundled Discogs-EffNet extractor, and visualize all completed embeddings as
a zoomable, draggable 2D point map on the Home page as its first content block,
available to all authenticated users. Each point is a track; clicking a point
plays the track in the global player.

Scope:

- background vector analysis queued after genre analysis completes, controlled
  by the `auto_start_vector_analysis` feature flag, with manual per-track
  start/stop/reset controls;
- persisted embedding and status fields on the shared `Track` row;
- authenticated vector map endpoint and Home-page chart panel.

Out of scope: using vector similarity for recommendations, searching, or
automatic playlist generation; per-user maps.

## Current behavior

- A dedicated Python `vector-analysis` service (`vector-analysis/app/main.py`)
  consumes vector analysis jobs from the Kafka topic
  `music.vector-analysis.jobs` through its own consumer group
  `music-lab-vector-analysis`, independent of `genre-analysis`. It downloads the
  track audio from S3, decodes it to mono 16 kHz PCM, builds Essentia-compatible
  mel frames, runs the Discogs-EffNet extractor over overlapping 128-frame
  windows (step 62 frames), takes the last 1280 values of its embedding output,
  and averages them into a 1280-dimensional track embedding.
- Progress is published to `music.vector-analysis.progress` (download, decode,
  extractor, averaging stages with percentages). Completion is published to
  `music.vector-analysis.completed` together with the averaged `embedding` and
  `processingTimeMs`; failures are published to
  `music.vector-analysis.failed`.
- The NestJS API stores vector state on the shared `Track` row:
  `vectorAnalysisStatus` (`NOT_STARTED`, `QUEUED`, `RUNNING`, `COMPLETED`,
  `FAILED`, `STOPPED`), `vectorAnalysisProgress`, `vectorAnalysisStage`,
  `vectorAnalysisError`, `vectorAnalysisRunId`,
  `vectorAnalysisProcessingTimeMs`, `vectorAnalyzedAt`, and the JSON
  `vectorEmbedding` array.
- Each vector job carries a `runId`. Progress, completion, and failure events
  with a stale run ID are ignored; Python workers check
  `GET /internal/analysis-state?type=vector` before starting a job.
- Automatic start: when genre analysis completes and vector analysis is still
  `NOT_STARTED`, the API enqueues a vector job if
  `auto_start_vector_analysis` is enabled. If the flag is disabled, vector
  analysis is marked `STOPPED` with stage `Не запущен` and can be started
  manually. Vector analysis does not wait for text analysis.
- Manual start enqueues vector analysis whenever audio is stored in S3 and the
  vector status is `NOT_STARTED`, `STOPPED`, or `FAILED` (works regardless of
  the auto-start flag). Stop marks `QUEUED`/`RUNNING` as `STOPPED`, clears the
  run ID, resets progress, and requests cancellation from the worker. Reset
  cancels the job, clears status/error/progress/processing time/analyzed time
  and deletes the stored embedding, returning the stage to not started. The
  downloaded audio is kept.
- Startup recovery re-enqueues stale `QUEUED`/`RUNNING` vector jobs (older than
  `STALE_JOB_MS` when audio exists in S3).
- Public track API responses include the vector status/progress/stage/error/run
  ID/processing-time/analyzed-at fields, but omit the raw `vectorEmbedding` to
  avoid sending large arrays in favorites snapshots, realtime updates, and
  per-track responses.
- Vector stage UI:
  - the track detail processing trace shows a `ChartScatter` vector stage with
    status/progress in the title and per-track start/pause/stop/reset/retry
    round icon buttons; progress bar is only shown for the download stage; the
    track detail information panel also shows a «Векторный анализ» row with
    its completion date and processing duration when available;
  - compact track rows (Home chart favorites, Медиатека lists, and track detail
    album lists) show a `ChartScatter` status icon between text analysis and
    the done check. When audio is downloaded and the vector stage is pending or
    failed, clicking the icon starts/retries vector analysis; request errors
    are shown inline.
- Home page `/` renders the «Векторное представление треков» panel as its first
  content block for all authenticated users (admins and regular users):
  - loads `GET /music/vector-map` and shows track count and explained variance
    ratios for the two principal components;
  - renders tracks as a Chart.js scatter plot (`vue-chartjs` `Scatter`,
    `chartjs-plugin-zoom`) in a zinc/no-shadow panel. Mouse wheel and pinch zoom
    the map, pointer dragging pans it; a «Сбросить масштаб» button resets zoom
    and an «Обновить» / retry button reloads data;
  - hovering a point shows a tooltip with title, artist, and album;
  - clicking a point selects the track (highlighted point, plus an amber marker
    when it is the currently playing track) and starts it in the global player
    using a queue of all map points with a `publicUrl`;
  - the selected track card shows cover, title, artist/album, a play/pause
    button (disabled with an explanation when `publicUrl` is unavailable), and
    up to three nearest tracks by cosine similarity; clicking a neighbor
    selects/plays it;
  - shows a skeleton placeholder while loading, inline request error with
    retry, playback error, and an empty state when no track has completed
    vector analysis.
- Map calculation (`buildVectorMap`): centers the embeddings by mean, builds
  the Gram matrix, finds the top two eigenpairs using power iteration with
  deflation and deterministic sign normalization, scales coordinates by the
  square root of each eigenvalue, and computes explained variance ratios from
  the Gram matrix trace. Each point also lists its three nearest other tracks
  by cosine similarity (rounded). Tracks with empty or non-finite embeddings,
  or with a different dimension than the first valid track, are skipped.
- `GET /music/vector-map` includes all tracks with
  `vectorAnalysisStatus = COMPLETED` regardless of user library ownership and
  resolves `publicUrl` from S3 when `s3Key` exists. The endpoint requires
  authentication but has no role restriction.

## API contract

- Per-track control (authenticated, current user's library; see
  [analysis-controls.md](./analysis-controls.md)):
  - `POST /music/favorites/tracks/:deezerId/analysis/vector/start`
  - `POST /music/favorites/tracks/:deezerId/analysis/vector/stop`
  - `POST /music/favorites/tracks/:deezerId/analysis/vector/reset`
  Each returns the updated public track row. Starting without downloaded audio
  or stopping an analysis that is not queued/running returns HTTP 400; a track
  not in the user's library returns HTTP 404.
- `GET /music/vector-map` (requires authentication; any authenticated role is
  allowed, anonymous requests get 401) returns:

```json
{
  "points": [
    {
      "deezerId": "123",
      "title": "Track",
      "artistName": "Artist",
      "albumTitle": "Album",
      "albumCoverMedium": "https://...",
      "albumCover": "https://...",
      "publicUrl": "https://.../tracks/123/file.mp3",
      "x": 0.123,
      "y": -0.456,
      "vectorAnalyzedAt": "2026-12-27T00:00:00.000Z",
      "processingTimeMs": 1234,
      "nearest": [
        { "deezerId": "456", "title": "Other", "similarity": 0.93 }
      ]
    }
  ],
  "summary": {
    "trackCount": 1,
    "explainedVarianceRatio": [0.42, 0.18]
  }
}
```

  For zero or one valid embedding, coordinates are `0` and ratios are `[0, 0]`.
- Kafka contracts (messages keyed by `trackId`):
  - `music.vector-analysis.jobs`:
    `{ trackId, deezerId, s3Key, runId }`
  - `music.vector-analysis.progress`:
    `{ trackId, deezerId, runId, percent, stage }`
  - `music.vector-analysis.completed`:
    `{ trackId, deezerId, runId, embedding: number[], processingTimeMs }`
  - `music.vector-analysis.failed`:
    `{ trackId, deezerId, runId, error }`
- Public track row vector fields: `vectorAnalysisStatus`,
  `vectorAnalysisProgress`, `vectorAnalysisStage`, `vectorAnalysisError`,
  `vectorAnalysisRunId`, `vectorAnalysisProcessingTimeMs`,
  `vectorAnalyzedAt`; `vectorEmbedding` is never returned publicly.

## Frontend implementation

- Status model and helpers: `front/src/entities/track/model/track-stages.ts`
  (`getVectorAnalysisStatus`, `vectorStageState`),
  `front/src/entities/track/index.ts`
- Compact status icon and clickable start: `front/src/entities/track/ui/TrackStatusIcons.vue`
- Track detail trace and actions:
  `front/src/pages/music/ui/MusicTrack.vue`,
  `front/src/pages/music/model/use-track-status.ts`,
  `front/src/entities/track/ui/TrackStatus.vue`
- Row action wiring: `front/src/entities/track/ui/TrackList.vue`,
  `ChartTrackList.vue`, and page models
  (`front/src/pages/music/model/use-track-analysis-actions.ts`,
  `use-media-library.ts`, `use-library-catalog.ts`,
  `use-deezer-track-actions.ts`, `front/src/pages/home/model/use-home.ts`,
  `use-genre-detail.ts`, `use-artist-detail.ts`, `use-album-detail.ts`,
  `use-playlist-detail.ts`)
- Admin per-track control API helpers: `front/src/shared/api/music.ts`
  (`setAdminTrackAnalysis`, `retryAdminTrack`) for the settings «Все треки»
  section
- API types and helpers: `front/src/shared/api/music.ts`
  (`AnalysisKind` includes `'vector'`, vector fields on
  `FavoriteTrackProgress`, `VectorMapPoint`, `VectorMapNeighbor`,
  `VectorMapResult`, `fetchVectorMap`), exported from
  `front/src/shared/api/index.ts`
- Home panel and chart:
  `front/src/pages/home/ui/VectorRepresentationPanel.vue`,
  `front/src/pages/home/ui/VectorMapChart.vue`,
  `front/src/pages/home/model/use-vector-map.ts`,
  rendered by `front/src/pages/home/ui/Home.vue`
- Dependencies in `front/package.json`: `chart.js`, `vue-chartjs`,
  `chartjs-plugin-zoom`

## Backend implementation

- Vector map projection and similarity:
  `back/src/modules/music/vector-map.ts` and `vector-map.spec.ts`
- Processing/queue/status/workers and recovery:
  `back/src/modules/music/track-processing.service.ts`
- Endpoints and vector map service:
  `back/src/modules/music/music.controller.ts`,
  `back/src/modules/music/music.service.ts`
- Public track serialization without embedding:
  `back/src/modules/music/music-library.service.ts`
- Kafka topics and event types:
  `back/src/infrastructure/kafka/kafka.topics.ts`
  (`VECTOR_ANALYSIS_*` topics, `VectorAnalysisJob`,
  `VectorAnalysisCompleted`)
- Feature flag default: `back/src/modules/feature-flags/feature-flags.service.ts`,
  `back/prisma/seed.mjs` (`auto_start_vector_analysis`)
- Prisma fields and migration: `back/prisma/schema.prisma` (`Track`),
  `back/prisma/migrations/20261227120000_add_vector_analysis/migration.sql`
- Python worker: `vector-analysis/app/main.py` (`VectorAnalyzer.analyze`,
  Kafka consumer, internal analysis-state verification, vector progress /
  completed / failed publishing, internal control endpoints)
- Vector worker image and dependencies: `vector-analysis/Dockerfile`,
  `vector-analysis/requirements.txt` (bundles the Discogs-EffNet extractor from
  `genre-analysis/models/mtg-jamendo/feature-extractor/` and its `LICENSE`/
  `NOTICE.md` at build time)
- Docker Compose topics, worker service, and backend URL: `docker-compose.yml`
  (`vector-analysis` service, `VECTOR_ANALYSIS_URL`, vector topics in
  `kafka-init`)

## Validation

```bash
cd back
npx prisma generate
npm test -- --run
npm run build

cd ../front
npm run build
npm run lint:fsd

cd ..
python3 -m py_compile genre-analysis/app/main.py vector-analysis/app/main.py
```

Automated tests cover `buildVectorMap` projection/neighbors/empty input and
track-processing vector enqueue/start/stop/reset/progress/completion/failure and
auto-start behavior (see `back/src/modules/music/*.spec.ts`).

Manual:

1. With `auto_start_vector_analysis` enabled, add a favorite track and verify
   genre analysis completes, vector analysis runs, progress updates appear in
   the detail processing trace, and the row's `ChartScatter` icon becomes
   completed.
2. Disable the flag and add another track; verify the vector stage becomes
   `STOPPED`/`Не запущен` after genre analysis, then start it manually from the
   track detail trace or row icon and verify it completes.
3. Stop a running vector analysis and verify it becomes `STOPPED`; press reset
   and verify the embedding/status are cleared while downloaded audio remains;
   start again to re-run.
4. Open `/`; verify the vector panel is the first content block for both admin
   and regular user accounts, the chart shows points, tooltips, zoom with
   wheel/pinch, pan by dragging, and reset zoom. Click a point and verify the
   track plays in the bottom player and the selected card shows track info and
   nearest tracks. Verify non-admin users can call `/music/vector-map` (200)
   while anonymous requests get 401.
5. Verify `GET /music/favorites` responses do not contain `vectorEmbedding`.

## Known limitations

- The vector map is global across all users' completed tracks and visible to
  every authenticated user; it is not filtered by the current user's library.
- Embeddings are stored as JSON arrays on the `Track` row and projection /
  neighbor computation runs synchronously in the API request
  (`O(n²)` Gram matrix and cosine comparisons); there is no caching or
  background recomputation.
- The settings map loads on mount and manual refresh only; it does not
  subscribe to realtime updates.
- The worker runs as a separate `vector-analysis` service process with its own
  Kafka consumer group (`music-lab-vector-analysis`) and `ANALYSIS_CONCURRENCY`
  limit; the genre service no longer consumes vector jobs. The worker image
  bundles the Discogs-EffNet extractor copied from
  `genre-analysis/models/mtg-jamendo` at build time.
- Worker cancellation is best-effort over internal HTTP; stale run IDs guard
  persisted state if the worker is unreachable.
- Changing `auto_start_vector_analysis` does not retroactively enqueue existing
  tracks or stop running jobs.
- The chart requires a browser with canvas and pointer events; no server-side
  rendering or data export is provided.
