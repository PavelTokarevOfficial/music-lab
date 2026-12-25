# Analysis controls (genre and text)

## Purpose and scope

Allow users to stop and start background analyses per track:

- genre analysis (MTG-Jamendo ONNX worker);
- text analysis (Demucs + whisper.cpp worker).

Automatic starting of analyses for newly added tracks is controlled separately
by feature flags on the settings page; see
[feature-flags.md](./feature-flags.md). Downloading is not affected by these
controls.

## Current behavior

- Per-track controls appear in the stage trace of each track card. An unstarted
  analysis shows only the round play button. A running/queued analysis shows a
  pause button (which pauses it) and a filled stop button (which cancels the job
  and removes its result as if it was never started). A paused or failed
  analysis shows the play/retry button and the stop button to remove the process
  and its result. A completed analysis shows no control buttons.
  Trace stage icons, titles, and action buttons use 20px icons/buttons and 16px
  text. Buttons match the stage trace icon size and have no text label; hover
  tooltip and aria-label describe the action (`Поставить на паузу`, `Запустить`,
  `Повторить`, `Остановить и удалить анализ`).
- Failed downloads show the same round icon retry button in the download stage
  trace instead of a text button next to the track removal button.
- Analysis start/stop/reset buttons are hidden while audio is still downloading
  or when the download failed and no audio is stored in S3.
- The favorite tracks page does not show a global stop/start block above the
  tracks. Automatic behaviour is configured only through feature flags.
- On Медиатека track rows (`/music` and `/music/tracks`), the compact genre and
  text analysis status icons are clickable when audio is downloaded and the
  analysis is pending or failed; clicking starts or retries that analysis via
  the same per-track start endpoint. Icons show a spinner during the request
  and request errors are shown inline above the list.
- Genre stop (`POST /music/favorites/tracks/:deezerId/analysis/genre/stop`)
  marks an `ANALYZING` or `DOWNLOADED` track as `STOPPED`, clears
  `analysisRunId`, resets progress to `0` and stage to `Остановлено`, and sends
  a best-effort cancel request to the genre worker.
- Genre start (`POST .../analysis/genre/start`) re-enqueues the track whenever
  audio is stored in S3 and the genre analysis is not already running or
  completed. It works even when the automatic genre start flag is off.
- Text stop (`POST .../analysis/text/stop`) marks a `QUEUED` or `RUNNING` text
  analysis as `STOPPED`, clears `textAnalysisRunId`, resets progress to `0` and
  stage to `Остановлено`, and cancels active text worker processes.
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
- Automatic-start flags affect only tracks entering analysis after download (or
  startup recovery): a disabled flag leaves that stage in `STOPPED` with stage
  `Не запущен` instead of enqueueing a job. Genre and text flags are
  independent. With genre auto-start disabled, text analysis still starts
  automatically after download when its own flag is enabled; text analysis does
  not wait for genre completion.
- Each Kafka job carries an unpredictable `runId`. The backend stores
  `analysisRunId` / `textAnalysisRunId` on `FavoriteTrack` and ignores progress,
  completion, failure, and text callback events whose `runId` does not match
  the current track run. Stop operations clear the run ID before cancelling the
  worker, so stale worker output cannot overwrite stopped state.
- Before starting a job, both Python workers query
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

## API contract

Per-track control (keyed by Deezer track ID):

- `POST /music/favorites/tracks/:deezerId/analysis/genre/start`
- `POST /music/favorites/tracks/:deezerId/analysis/genre/stop`
- `POST /music/favorites/tracks/:deezerId/analysis/genre/reset`
- `POST /music/favorites/tracks/:deezerId/analysis/text/start`
- `POST /music/favorites/tracks/:deezerId/analysis/text/stop`
- `POST /music/favorites/tracks/:deezerId/analysis/text/reset`

Each per-track endpoint returns the updated public track row. Invalid states
(for example stopping an analysis that is not running, or starting before audio
is downloaded) return HTTP 400; an unknown track returns HTTP 404.

Internal worker contract (requires `x-internal-token` when
`INTERNAL_SERVICE_TOKEN` is configured):

- `GET /internal/analysis-state?type=genre|text&trackId=<trackId>&runId=<runId>`
  -> `{ shouldRun }`.
- `POST /internal/control/cancel` with `{ trackId, runId? }` on each worker
  (`genre-analysis` and `text-analysis`).
- `GET /internal/control/status` returns `{ paused, active }`.

The workers also expose internal pause/resume endpoints, but global analysis
controls are not exposed in the UI or backend API and automatic-start flags do
not pause active jobs.

## Frontend implementation

- API helpers: `front/src/shared/api/music.ts` (`setTrackAnalysis`, `retryTrack`)
- Stage model and per-track actions: `front/src/pages/music/model/use-track-status.ts`,
  `front/src/pages/music/model/use-track-analysis-actions.ts`,
  `front/src/entities/track/model/track-stages.ts`
- Stage rendering: `front/src/entities/track/ui/TrackStatus.vue`
- Automatic-start settings: `front/src/pages/settings/ui/Settings.vue`,
  `front/src/pages/settings/ui/FeatureFlagsPanel.vue`,
  `front/src/pages/settings/model/use-feature-flags.ts`,
  `front/src/pages/settings/api/feature-flags.ts`
- Realtime composable and types: `front/src/shared/api/music-realtime.ts`,
  `front/src/shared/api/music.ts`

## Backend implementation

- Per-track control logic, run IDs, state checks, and worker HTTP calls:
  `back/src/modules/music/track-processing.service.ts`
- Public routes: `back/src/modules/music/music.controller.ts`,
  `back/src/modules/music/music.service.ts`
- Internal analysis state route:
  `back/src/modules/music/internal-analysis.controller.ts`
- Automatic-start flags reading and persistence:
  `back/src/modules/feature-flags/feature-flags.service.ts`,
  `back/prisma/schema.prisma` (`FeatureFlag`)
- Python workers control endpoints and cancellation-aware job handling:
  `genre-analysis/app/main.py`, `text-analysis/app/main.py`

## Validation

```bash
cd back
npm run prisma:generate
npm test
npm run build

cd ../front
npm run build

cd ..
python3 -m py_compile genre-analysis/app/main.py text-analysis/app/main.py
docker compose up --build
```

Manual:

1. Start a track analysis and press the stop icon on the genre stage; verify
   the track becomes `STOPPED` and the icon changes to start. Press start and
   verify a new run begins.
2. During text transcription press the stop icon on the text stage; verify the
   worker processes are terminated and the text stage shows `Остановлено`.
   Press start and verify transcription restarts.
3. Press the stop icon on the genre stage; verify genre results and the active
   worker run are removed and the stage returns to the not-started state with
   only the play button. Press stop on the text stage; verify transcription is
   cancelled, the stored text result disappears, and the stage shows the start
   button again.
4. Start downloading a track and verify no analysis start buttons appear on the
   genre or text stages until the download completes. Make a download fail and
   verify the retry icon appears on the download stage in the trace style,
   without a text retry button next to `Удалить`.
5. Turn off `auto_start_genre_analysis` in `/settings`, add a new track, and
   verify genre analysis stays stopped while text analysis starts automatically.
   Press start on the track's genre stage and verify it runs.
6. Turn off `auto_start_text_analysis`, add a track, and verify text analysis
   stays `STOPPED` until started manually for that track.

## Known limitations

- Worker cancellation is performed through internal HTTP calls with a 5-second
  timeout; if a worker is temporarily unreachable, cancellation is not retried
  automatically, although stale run IDs still prevent outdated results from
  being stored.
- Automatic-start flags are global and are evaluated only when a track enters
  analysis after download or recovery; changing a flag does not retroactively
  enqueue existing stopped tracks.
- Downloading continues while analyses are stopped.
- Authentication and per-user ownership are not configured; controls are
  global to the application.
