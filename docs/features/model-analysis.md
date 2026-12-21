# MTG-Jamendo Genre audio analysis

## Purpose and scope

Run the bundled MTG-Jamendo Genre model against favorite track audio and store
its top multi-label genre predictions on the track row. The old manual upload
page, model catalog, model selector, and standalone analysis API were removed.

## Current behavior

- Favorite track audio is analyzed by a dedicated Python genre-analysis service service
  through Kafka.
- The analyzer consumes `music.analysis.jobs`, downloads the MP3 from S3, decodes
  audio to mono 16 kHz PCM, extracts Essentia-compatible mel frames, runs the
  Discogs-EffNet feature extractor, and passes its embeddings to the 87-class
  MTG-Jamendo genre head.
- Progress and stage updates are published to `music.analysis.progress`.
  The Python genre-analysis service reports download/decode, mel preparation, extractor,
  classification, and ranking stages in incremental percentages rather than
  only publishing start/end percentages.
  Completed results are published to `music.analysis.completed`; failures are
  published to `music.analysis.failed`.
- Results contain the top 15 official class labels and their independent
  sigmoid scores. Scores are not normalized with softmax.
- The NestJS API consumes analysis events and stores `genres`, `analysisPayload`
  and `processingTimeMs` directly on `FavoriteTrack`.
- Progress and results are broadcast to the frontend over `/updates` as
  `track-progress` and `music-updated`.
- ONNX graph files and official metadata are bundled in the Python genre-analysis service
  image under `genre-analysis/models/mtg-jamendo`.

## API contract

There is no HTTP upload or standalone analysis endpoint. The contract is the
Kafka event contract described in
[track-processing.md](./track-processing.md):

- `music.analysis.jobs`: `{ trackId, deezerId, s3Key, duration }`.
- `music.analysis.progress`: `{ trackId, deezerId, percent, stage }`.
- `music.analysis.completed`: `{ trackId, deezerId, genres, payload, processingTimeMs }`.
- `music.analysis.failed`: `{ trackId, deezerId, error }`.

Result fields persisted on `FavoriteTrack`:

- `genres` — ranked `{genre, probability}` entries.
- `analysisPayload` — generic model payload JSON.
- `processingTimeMs` — elapsed inference time in milliseconds.
- `analysisProgress`, `analysisStage`, and `analysisError` for progress/error UI.

## Implementation

- Python genre-analysis service entry point and Kafka consumer: `genre-analysis/app/main.py`
- Python runtime: FastAPI health endpoint, aiokafka, boto3, NumPy and
  ONNX Runtime CPU.
- Bundled graphs and metadata: `genre-analysis/models/mtg-jamendo/`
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
- ONNX inference runs in the dedicated Python genre-analysis service process.
- Audio decoding uses the `ffmpeg` executable installed in the Python genre-analysis service
  image.
- The bundled Essentia model files are distributed under the license included
  in `genre-analysis/models/mtg-jamendo/LICENSE`; attribution and noncommercial/no-
  derivatives terms apply.
- Results average scores over overlapping 128-frame EffNet windows and show the
  15 highest-scoring tags.
- Analysis concurrency is controlled by `ANALYSIS_CONCURRENCY` per analyzer
  process and by Kafka partition count; scale analyzer replicas for more
  throughput.
- Authentication and user ownership are not configured.
