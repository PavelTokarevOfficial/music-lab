# AI model management and audio analysis

## Purpose and scope

Provide a local, static-catalog workflow for installing supported AI models,
uploading audio, running local inference, and storing results. S3 is a generic
object store; database records use a file type instead of assuming every object
is audio.

## Current behavior

- `/` displays all uploaded tracks, allows upload and deletion, and starts analysis per track
  only after the track has been uploaded.
- `/models` shows the project-local catalog, download status, progress, cancellation,
  installation size, and deletion.
- The backend does not search Hugging Face or accept arbitrary repositories.
- The `/updates` Socket.IO namespace pushes library snapshots after upload, delete,
  analysis status/progress changes, cancellation, completion, or failure.
- Model downloads retrieve only files explicitly declared in the catalog.
- Audio is streamed to S3, a `StoredFile` database record is created, and the HTTP
  request returns immediately after creating an `AnalysisJob`.
- The first AST/ONNX runtime performs local inference and stores the top-ranked
  AudioSet probabilities as analysis results.

## API contract

### `GET /models`

Returns the static catalog merged with installed/download state.

### `POST /models/:catalogId/download`

Starts the specific catalog model download.

### `POST /models/:catalogId/download/cancel`

Cancels an active download.

### `DELETE /models/:catalogId`

Deletes the installed model files from the server and resets database status.

### `POST /analysis`

Multipart fields:

- `catalogId`: identifier from the local catalog
- `file`: uploaded audio file

The response is the created `AnalysisJob`. Status values are `PENDING`,
`PROCESSING`, `COMPLETED`, `FAILED`, or `CANCELLED`.

### `GET /analysis/:jobId`

Returns the job, linked stored file, model, and result when available.

### `POST /analysis/:jobId/cancel`

Cancels an active `PENDING` or `PROCESSING` job, terminates the ONNX worker, and
sets status to `CANCELLED`.

### `GET /analysis/files`

Returns uploaded audio files and the latest analysis job for each file.

### `POST /analysis/files`

Multipart upload with the `file` field. This stores the original audio in S3 and
returns the stored file record without starting inference.

### `POST /analysis/files/:fileId/analyze`

Starts an analysis job for an already uploaded file. JSON body:

```json
{"catalogId":"ast-audioset"}
```

### `DELETE /analysis/files/:fileId`

Deletes the original object from S3 and deletes the database file with all linked jobs and results.

Result fields:

- `genres`: ranked labels and probabilities
- `duration`: track duration in seconds
- `modelName`
- `modelVersion`

## Frontend implementation

- Testing page: `front/src/pages/home/ui/Home.vue`
- Model management: `front/src/pages/models/ui/Models.vue`
- Routes: `front/src/app/providers/router/index.ts`
- Navigation: `front/src/widgets/header/ui/Header.vue`
- Updates: Socket.IO namespace `/updates`, events `library-updated` and `models-updated`.
- Neither page uses timer-based list polling.
- Model catalog connects one WebSocket and keeps HTTP bootstrap loading for initial
  availability. An empty real-time snapshot never clears a loaded catalog.

## Backend implementation

- Static catalog: `back/src/modules/models/model-catalog.ts`
- Download manager: `back/src/modules/models/model-manager.service.ts`
- ONNX runtime: `back/src/modules/models/model-runtime.service.ts`
- Analysis service: `back/src/modules/analysis/analysis.service.ts`
- S3 integration: `back/src/infrastructure/s3/s3.service.ts`
- Prisma entities: `back/prisma/schema.prisma`

The database stores generic `StoredFile` records with `fileType` values:
`AUDIO`, `MODEL`, `IMAGE`, `DOCUMENT`, and `OTHER`. Model files and their exact
S3 integration can reuse the same storage service as audio.

## Validation

```bash
cd back
npm run prisma:generate
npm run prisma:push
npm run test
npm run build

cd ../front
npm run build
```

Manual:

1. Open `/models`.
2. Download the AST AudioSet model.
3. Confirm the status changes to `INSTALLED`.
4. Open `/`, select the model, upload an MP3, and start analysis.
5. Confirm the job completes and the result lists labels and probabilities.

## Known limitations

- Authentication and user ownership are not present in the project.
- The AST runtime uses a quantized ONNX model and local FFmpeg preprocessing.
- ONNX inference runs in an isolated worker thread and has a 300-second timeout.
- Analysis jobs expose `progress` (0–100) and `stage` (`Queued`, `Downloading audio`,
  `Preparing audio`, `Decoding audio`, `Extracting features`, `Running ONNX inference`,
  `Calculating probabilities`, `Completed`, or `Failed`). ONNX Runtime exposes no
  internal inference percentage, so this is phase-based progress.
- Backend CPU and memory are limited to 1 CPU and 1 GB for ONNX jobs.
- The first runtime limits decoded audio to a 10-second window.
- The HTTP upload limit is 100 MB across both nginx and the backend multipart parser.
- The quantized model is large and download time depends on server bandwidth.
- A queue worker or distributed job executor is not configured; the first
  implementation uses in-process asynchronous execution.
