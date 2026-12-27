# Analysis controls (genre, text and vector)

## Purpose and scope

Allow users to stop and start background analyses per track:

- genre analysis (MTG-Jamendo ONNX worker);
- text analysis (`faster-whisper` worker);
- vector representation analysis (Discogs-EffNet averaged embedding in the
  separate `vector-analysis` worker, queued after genre analysis completes).

Automatic starting of analyses for newly added tracks is controlled separately
by feature flags on the settings page; see
[feature-flags.md](./feature-flags.md) and
[vector-analysis.md](./vector-analysis.md). Downloading is not affected by these
controls.

## Current behavior

- Per-track controls appear in the stage trace of each track card. An unstarted
  analysis shows only the round play button. A running/queued analysis shows a
  pause button (which pauses it) and a filled stop button (which cancels the job
  and removes its result as if it was never started). A paused or failed
  analysis shows the play/retry button and the stop button to remove the process
  and its result. A completed analysis shows no control buttons. This applies
  independently to the genre, text, and vector stages.
  Trace stage icons, titles, and action buttons use 20px icons/buttons and 16px
  text. Buttons match the stage trace icon size and have no text label; hover
  tooltip and aria-label describe the action (`Поставить на паузу`, `Запустить`,
  `Повторить`, `Остановить и удалить анализ`).
- Failed downloads show the same round icon retry button in the download stage
  trace instead of a text button next to the track removal button. On compact
  track rows (Home chart favorites, Медиатека tracks, and track detail album
  tracks), the failed download status icon is also clickable and retries the
  download directly (`POST /music/favorites/tracks/:deezerId/retry`) with a
  spinner while the request is in flight.
- Analysis start/stop/reset buttons are hidden while audio is still downloading
  or when the download failed and no audio is stored in S3.
- The favorite tracks page does not show a global stop/start block above the
  tracks. Automatic behaviour is configured only through feature flags.
- On Медиатека and Home compact track rows, the genre, text, and vector analysis
  status icons are clickable when audio is downloaded and that analysis is
  pending or failed; clicking starts or retries that analysis via the same
  per-track start endpoint. Icons show a spinner during the request and request
  errors are shown inline above the list. The row also shows a `ChartScatter`
  vector icon between the text and done icons.
- Genre stop (`POST /music/favorites/tracks/:deezerId/analysis/genre/stop`)
  marks an `ANALYZING` or `DOWNLOADED` track as `STOPPED`, clears
  `analysisRunId`, resets progress to `0` and stage to `Остановлено`, and sends
  a best-effort cancel request to the genre worker.
- Genre start (`POST .../analysis/genre/start`) re-enqueues the track whenever
  audio is stored in S3 and the genre analysis is not already running or
  completed. It works even when the automatic genre start flag is off.
- Text stop (`POST .../analysis/text/stop`) marks a `QUEUED` or `RUNNING` text
  analysis as `STOPPED`, clears `textAnalysisRunId`, resets progress to `0` and
  stage to `Остановлено`, and cancels the active text worker job.
- Text start (`POST .../analysis/text/start`) re-enqueues the track whenever
  audio is stored in S3 and text analysis is stopped, failed, or not started.
  It works even when the automatic text start flag is off.
- Genre reset (`POST .../analysis/genre/reset`) keeps the downloaded audio,
  cancels the genre worker job, clears `genres`, `analysisPayload`,
  `analysisRunId`, `analysisError`, progress, processing time, and analyzed
  timestamp, and returns the track to `DOWNLOADED` with the genre stage not
  started, as if it was never run.
- Text reset (`POST .../analysis/text/reset`) cancels the text worker job,
  clears text progress, error, run ID, processing time, and completion
  timestamp, sets `textAnalysisStatus` to `NOT_STARTED`, clears
  `textAnalysisS3Key`, and
  deletes the stored text-analysis result from S3. The downloaded audio itself
  is kept.
- Vector stop (`POST .../analysis/vector/stop`) marks a `QUEUED` or `RUNNING`
  vector analysis as `STOPPED`, clears `vectorAnalysisRunId`, resets progress to
  `0` and stage to `Остановлено`, and cancels the vector worker job.
- Vector start (`POST .../analysis/vector/start`) enqueues vector analysis
  whenever audio is stored in S3 and vector analysis is stopped, failed, or not
  started; it is a no-op when already queued, running, or completed. It works
  even when the automatic vector start flag is off.
- Vector reset (`POST .../analysis/vector/reset`) cancels the vector worker job,
  clears vector progress, error, run ID, processing time, completion timestamp,
  and stored `vectorEmbedding`, and sets `vectorAnalysisStatus` to
  `NOT_STARTED`. The downloaded audio itself is kept.
- Automatic-start flags affect only tracks entering analysis after download (or
  startup recovery): a disabled flag leaves that stage in `STOPPED` with stage
  `Не запущен` instead of enqueueing a job. Genre and text flags are
  independent: with genre auto-start disabled, text analysis still starts
  automatically after download when its own flag is enabled; text analysis does
  not wait for genre completion. Vector analysis is evaluated when genre
  analysis completes: if `auto_start_vector_analysis` is enabled it is
  enqueued then, otherwise it is marked `STOPPED`/`Не запущен` and can be
  started manually (it does not run automatically when genre auto-start is off
  and genre analysis was never run).
- Each Kafka job carries an unpredictable `runId`. The backend stores
  `analysisRunId` / `textAnalysisRunId` / `vectorAnalysisRunId` on the shared
  `Track` row and ignores progress, completion, failure, and text callback
  events whose `runId` does not match the current track run. Stop operations
  clear the run ID before cancelling the worker, so stale worker output cannot
  overwrite stopped state.
- Before starting a job, the Python workers query
  `GET /internal/analysis-state` on the backend. If the job's run ID is no
  longer current (stopped or superseded), the worker skips it. Active jobs are
  cancelled through internal worker control endpoints; cancellation is
  best-effort, and the run ID guard still protects persisted state when a
  worker is unreachable.

## Track statuses

Genre analysis uses `TrackProcessingStatus.STOPPED` in addition to the existing
download/analysis statuses. `STOPPED` means the audio is stored in S3 and genre
analysis is stopped or was not started automatically. It is excluded from
startup recovery and can be started manually per track.

Text analysis uses `textAnalysisStatus = STOPPED` alongside `NOT_STARTED`,
`QUEUED`, `RUNNING`, `COMPLETED`, and `FAILED`.

Vector analysis uses `vectorAnalysisStatus = STOPPED` alongside `NOT_STARTED`,
`QUEUED`, `RUNNING`, `COMPLETED`, and `FAILED`.

## API contract

Per-track control (keyed by Deezer track ID, authenticated and scoped to the
current user's library):

- `POST /music/favorites/tracks/:deezerId/analysis/genre/start`
- `POST /music/favorites/tracks/:deezerId/analysis/genre/stop`
- `POST /music/favorites/tracks/:deezerId/analysis/genre/reset`
- `POST /music/favorites/tracks/:deezerId/analysis/text/start`
- `POST /music/favorites/tracks/:deezerId/analysis/text/stop`
- `POST /music/favorites/tracks/:deezerId/analysis/text/reset`
- `POST /music/favorites/tracks/:deezerId/analysis/vector/start`
- `POST /music/favorites/tracks/:deezerId/analysis/vector/stop`
- `POST /music/favorites/tracks/:deezerId/analysis/vector/reset`

Each per-track endpoint returns the updated public track row. Invalid states
(for example stopping an analysis that is not running, or starting before audio
is downloaded) return HTTP 400; an unknown track or a track not in the user's
library returns HTTP 404.

Admin global controls (authenticated `ADMIN`, keyed by Deezer track ID,
regardless of user library links, used by `/settings/tracks`):

- `POST /music/admin/tracks/:deezerId/analysis/genre/start|stop|reset`
- `POST /music/admin/tracks/:deezerId/analysis/text/start|stop|reset`
- `POST /music/admin/tracks/:deezerId/analysis/vector/start|stop|reset`
- `POST /music/admin/tracks/:deezerId/retry`
- `POST /music/admin/tracks/retry-failed-downloads` (batch retry for all
  shared tracks with a download error; used by the `/settings/tracks` bulk bar)

Unknown analysis kind or action returns HTTP 400; an unknown track returns HTTP
404; non-admin users get HTTP 403.

Internal worker contract (requires `x-internal-token` when
`INTERNAL_SERVICE_TOKEN` is configured):

- `GET /internal/analysis-state?type=genre|text|vector&trackId=<trackId>&runId=<runId>`
  -> `{ shouldRun }`.
- `POST /internal/control/cancel` with `{ trackId, runId? }` on each worker
  (`genre-analysis`, `text-analysis`, and `vector-analysis`).
- `GET /internal/control/status` returns `{ paused, active }`.

The workers also expose internal pause/resume endpoints, but global analysis
controls are not exposed in the UI or backend API and automatic-start flags do
not pause active jobs.

## Frontend implementation

- API helpers: `front/src/shared/api/music.ts` (`setTrackAnalysis`, `retryTrack`,
  `setAdminTrackAnalysis`, `retryAdminTrack`, `deleteTrackCompletely`)
- Stage model and per-track actions: `front/src/pages/music/model/use-track-status.ts`,
  `front/src/pages/music/model/use-track-analysis-actions.ts`,
  `front/src/entities/track/model/track-stages.ts`
- Stage rendering: `front/src/entities/track/ui/TrackStatus.vue`
- Compact status icons and retry/start actions:
  `front/src/entities/track/ui/TrackStatusIcons.vue`,
  `front/src/entities/track/ui/TrackList.vue`,
  `front/src/entities/track/ui/ChartTrackList.vue`,
  page models `use-media-library.ts`, `use-library-catalog.ts`,
  `use-deezer-track-actions.ts`, `use-home.ts`, `use-genre-detail.ts`,
  `use-artist-detail.ts`, `use-album-detail.ts`, `use-playlist-detail.ts`
- Admin settings layout, feature flags, and all-tracks management:
  `front/src/pages/settings/ui/SettingsLayout.vue`,
  `front/src/pages/settings/ui/SettingsFeatureFlagsPage.vue`,
  `front/src/pages/settings/ui/FeatureFlagsPanel.vue`,
  `front/src/pages/settings/ui/SettingsAllTracksPage.vue`,
  `front/src/pages/settings/model/use-admin-tracks.ts`,
  `front/src/pages/settings/api/feature-flags.ts`
- Home vector map panel:
  `front/src/pages/home/ui/VectorRepresentationPanel.vue`,
  `front/src/pages/home/ui/VectorMapChart.vue`,
  `front/src/pages/home/model/use-vector-map.ts`
- Realtime composable and types: `front/src/shared/api/music-realtime.ts`,
  `front/src/shared/api/music.ts`

## Backend implementation

- Per-track control logic, run IDs, state checks, and worker HTTP calls:
  `back/src/modules/music/track-processing.service.ts`
- Public and admin-global control routes:
  `back/src/modules/music/music.controller.ts`,
  `back/src/modules/music/music.service.ts`
- Internal analysis state route:
  `back/src/modules/music/internal-analysis.controller.ts`
- Automatic-start flags reading and persistence:
  `back/src/modules/feature-flags/feature-flags.service.ts`,
  `back/prisma/schema.prisma` (`FeatureFlag`)
- Python workers control endpoints and cancellation-aware job handling:
  `genre-analysis/app/main.py`, `text-analysis/app/main.py`,
  `vector-analysis/app/main.py`

## Validation

```bash
cd back
npm run prisma:generate
npm test
npm run build

cd ../front
npm run build
npm run lint:fsd

cd ..
python3 -m py_compile genre-analysis/app/main.py text-analysis/app/main.py text-analysis/app/lyrics.py vector-analysis/app/main.py
python3 -m unittest discover -s text-analysis/tests
docker compose up --build
```

Manual:

1. Start a track analysis and press the stop icon on the genre stage; verify
   the track becomes `STOPPED` and the icon changes to start. Press start and
   verify a new run begins.
2. During text transcription press the stop icon on the text stage; verify the
   worker job is cancelled and the text stage shows `Остановлено`. Press start
   and verify transcription restarts.
3. During vector analysis press the stop icon on the vector stage; verify it
   becomes `STOPPED`, then press reset and verify `vectorEmbedding` and status
   are cleared while audio remains downloaded.
4. Press the stop icon on the genre stage; verify genre results and the active
   worker run are removed and the stage returns to the not-started state with
   only the play button. Press stop on the text stage; verify transcription is
   cancelled, the stored text result disappears, and the stage shows the start
   button again.
5. Start downloading a track and verify no analysis start buttons appear on the
   genre, text, or vector stages until the download completes. Make a download
   fail and verify the retry icon appears on the download stage in the trace
   style and the failed download icon in compact track rows retries the
   download.
6. Turn off `auto_start_genre_analysis` in `/settings`, add a new track, and
   verify genre analysis stays stopped while text analysis starts automatically.
   Press start on the track's genre stage and verify it runs.
7. Turn off `auto_start_text_analysis`, add a track, and verify text analysis
   stays `STOPPED` until started manually for that track.
8. Turn off `auto_start_vector_analysis`, let genre analysis complete, and
   verify vector analysis stays `STOPPED`/`Не запущен`; press the vector icon in
   a track row (or start in the detail trace) and verify it runs.
9. Open `/settings/tracks` as admin, click a pending/failed/stopped analysis
   icon on a track not linked to the admin's library, and verify the admin
   endpoint starts that analysis and updates the row; open that track's nested
   detail page `/settings/tracks/:deezerId` and verify the processing trace
   actions also use the admin endpoints; verify non-admin users get `403` from
   `/music/admin/tracks/:deezerId/analysis/...`.

## Known limitations

- Worker cancellation is performed through internal HTTP calls with a 5-second
  timeout; if a worker is temporarily unreachable, cancellation is not retried
  automatically, although stale run IDs still prevent outdated results from
  being stored.
- Automatic-start flags are global and are evaluated only when a track enters
  analysis after download or recovery (and for vector analysis when genre
  analysis completes); changing a flag does not retroactively enqueue existing
  stopped tracks.
- Downloading continues while analyses are stopped.
- Regular track controls are authenticated and scoped to the current user's
  shared track rows; admin global control routes bypass library links and
  operate directly on shared tracks. The vector map endpoint is available to
  all authenticated users and is global across all tracks.
