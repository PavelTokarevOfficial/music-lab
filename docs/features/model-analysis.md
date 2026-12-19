# MTG-Jamendo Genre audio analysis

## Purpose and scope

Upload audio, run one bundled MTG-Jamendo Genre model, and inspect its top
multi-label genre predictions. There is no model catalog, model selector,
download flow, or model-management page.

## Current behavior

- `/` opens an upload dialog from the `+` button, then starts analysis against
  the bundled MTG-Jamendo Genre model. Analysis job states use the shared
  Marker and Progress UI components. Upload success and API/network errors are
  presented as accessible toast notifications. The app uses the shadcn dark
  theme, and progress labels remain on one line at narrow widths.
- The backend decodes audio to mono 16 kHz PCM, extracts Essentia-compatible
  mel frames, runs the Discogs-EffNet feature extractor, and passes its
  embeddings to the 87-class MTG-Jamendo genre head.
- Results contain the top 15 official class labels and their independent
  sigmoid scores. Scores are not normalized with softmax.
- Analysis progress and status updates are broadcast over `/updates` using the
  `library-updated` event.
- ONNX graph files and official metadata are bundled under
  `back/models/mtg-jamendo` and copied into the backend image at build time.

## API contract

### `POST /analysis/files/:fileId/analyze`

Starts MTG-Jamendo analysis for an already uploaded audio file. It requires no
request body or model identifier.

### `POST /analysis`

Multipart upload with a `file` field. Stores the audio and starts analysis with
the bundled model.

### `GET /analysis/:jobId`

Returns the job, linked audio file, and result when available.

### `POST /analysis/:jobId/cancel`

Cancels an active analysis job and terminates its ONNX worker.

### `GET /files` and `POST /files`

List uploaded files or upload a file without starting analysis.

### `DELETE /files/:fileId`

Deletes an uploaded audio object and its associated analysis jobs/results.

Result fields include `genres` (ranked `{genre, probability}` entries),
`duration` (audio length in seconds), `processingTimeMs` (elapsed inference
time in milliseconds, persisted in the database), `modelName`, and
`modelVersion`. The timing field is nullable to preserve older result rows;
new analyses always populate it.

Each result can also persist generic `payload` JSON. MTG-Jamendo stores its
genre payload there while retaining `genres` for the existing API/UI contract.

## Implementation

- Testing page: `front/src/pages/home/ui/Home.vue`
- Shared upload dialog controls and status marker:
  `front/src/shared/ui/dialog/`, `front/src/shared/ui/input/`,
  `front/src/shared/ui/marker/`, `front/src/shared/ui/progress/`,
  `front/src/shared/ui/toast/`
- Router and navigation: `front/src/app/providers/router/index.ts`,
  `front/src/widgets/header/ui/Header.vue`
- Analysis API and jobs: `back/src/modules/analysis/analysis.controller.ts`,
  `back/src/modules/analysis/analysis.service.ts`
- File management: `back/src/modules/files/files.controller.ts`,
  `back/src/modules/files/files.service.ts`
- Realtime gateway: `back/src/modules/realtime/realtime.gateway.ts`,
  `back/src/modules/realtime/realtime.module.ts`
- MTG-Jamendo runtime and isolated worker:
  `back/src/modules/analysis/runtimes/mtg-jamendo/mtg-jamendo-runtime.service.ts`,
  `back/src/modules/analysis/runtimes/mtg-jamendo/mtg-jamendo-runtime.worker.ts`
- Generic runtime contract and registry:
  `back/src/modules/analysis/runtimes/analysis-runtime.ts`,
  `back/src/modules/analysis/runtimes/analysis-runtime.registry.ts`
- Bundled graphs and metadata: `back/models/mtg-jamendo/`
- Runtime: `onnxruntime-node`

## Validation

```bash
cd back
npm run prisma:generate
npm test
npm run build

cd ../front
npm run build
```

Manual: upload a song on `/`, start analysis, and verify that the job completes
with genre labels, scores, progress stages, and no model selection step.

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
- Authentication and user ownership are not configured.
