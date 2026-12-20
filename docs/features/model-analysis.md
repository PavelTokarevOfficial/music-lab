# MTG-Jamendo Genre audio analysis

## Purpose and scope

Run the bundled MTG-Jamendo Genre model against favorite track audio and store
its top multi-label genre predictions on the track row. The old manual upload
page, model catalog, model selector, and standalone analysis API were removed.

## Current behavior

- Favorite track audio is analyzed in the background by the analyzer worker
  process (`back/src/worker.ts`) through Kafka.
- The worker consumes `music.analysis.jobs`, downloads the MP3 from S3, decodes
  audio to mono 16 kHz PCM, extracts Essentia-compatible mel frames, runs the
  Discogs-EffNet feature extractor, and passes its embeddings to the 87-class
  MTG-Jamendo genre head.
- Progress and stage updates are published to `music.analysis.progress`.
  Completed results are published to `music.analysis.completed`; failures are
  published to `music.analysis.failed`.
- Results contain the top 15 official class labels and their independent
  sigmoid scores. Scores are not normalized with softmax.
- The NestJS API consumes analysis events and stores `genres`, `analysisPayload`,
  `processingTimeMs`, `modelName`, and `modelVersion` directly on
  `FavoriteTrack`.
- Progress and results are broadcast to the frontend over `/updates` as
  `track-progress` and `music-updated`.
- ONNX graph files and official metadata are bundled under
  `back/models/mtg-jamendo` and copied into the backend image at build time.
  `MODELS_DIR` defaults to `./models` and resolves `mtg-jamendo/` beneath it.

## API contract

There is no HTTP upload or standalone analysis endpoint. The contract is the
Kafka event contract described in
[track-processing.md](./track-processing.md):

- `music.analysis.jobs`: `{ trackId, deezerId, s3Key, duration }`.
- `music.analysis.progress`: `{ trackId, deezerId, percent, stage }`.
- `music.analysis.completed`: `{ trackId, deezerId, genres, payload, processingTimeMs, modelName, modelVersion }`.
- `music.analysis.failed`: `{ trackId, deezerId, error }`.

Result fields persisted on `FavoriteTrack`:

- `genres` — ranked `{genre, probability}` entries.
- `analysisPayload` — generic model payload JSON.
- `processingTimeMs` — elapsed inference time in milliseconds.
- `modelName` and `modelVersion`.
- `analysisProgress`, `analysisStage`, and `analysisError` for progress/error UI.

## Implementation

- Analyzer worker entry point: `back/src/worker.ts`, `back/src/worker.module.ts`
- Kafka analysis consumer: `back/src/modules/analysis/analysis-worker.service.ts`
- Runtime registry and module:
  `back/src/modules/analysis/runtimes/analysis-runtime.registry.ts`,
  `back/src/modules/analysis/analysis-runtime.module.ts`
- MTG-Jamendo runtime and isolated worker:
  `back/src/modules/analysis/runtimes/mtg-jamendo/mtg-jamendo-runtime.service.ts`,
  `back/src/modules/analysis/runtimes/mtg-jamendo/mtg-jamendo-runtime.worker.ts`
- Generic runtime contract: `back/src/modules/analysis/runtimes/analysis-runtime.ts`
- Bundled graphs and metadata: `back/models/mtg-jamendo/`
- Runtime: `onnxruntime-node`
- API-side event handling and persistence:
  `back/src/modules/music/track-processing.service.ts`

## Validation

```bash
cd back
npm run prisma:generate
npm test
npm run build

cd ../front
npm run build
```

Manual: add a favorite track on `/music/tracks`, wait for download completion,
and verify that analysis progress, genre labels, scores, and processing time
appear on the track card.

## Known limitations

- Audio input is capped at 600 seconds by the decoder.
- ONNX inference runs in a worker thread with a 300-second timeout.
- Audio decoding uses the bundled `ffmpeg-static` binary when available and
  falls back to the system `ffmpeg` executable installed in the backend Docker
  image.
- The bundled Essentia model files are distributed under the license included
  in `back/models/mtg-jamendo/LICENSE`; attribution and noncommercial/no-
  derivatives terms apply.
- Results average scores over overlapping 128-frame EffNet windows and show the
  15 highest-scoring tags.
- Analysis concurrency is controlled by `ANALYSIS_CONCURRENCY` per analyzer
  process and by Kafka partition count; scale analyzer replicas for more
  throughput.
- Authentication and user ownership are not configured.
