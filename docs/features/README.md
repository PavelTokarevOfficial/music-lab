# Feature documentation

This index describes product behavior. Implementation details live in the
frontend and backend instruction documents, while feature documents describe
the behavior and contract across both sides.

## Features

| Feature | Status | Frontend | Backend |
| --- | --- | --- | --- |
| [Application shell and navigation](./application-shell.md) | Implemented | Vue Router with nested Home (`/`) and Медиатека (`/music`) catalog routes, fixed floating glass header with text links and a context back arrow, zinc gray + amber theme | N/A |
| [Docker Compose and Prisma](./docker-prisma.md) | Implemented | Nginx and Docker service | Prisma, PostgreSQL, Kafka, S3/MinIO, Python genre-analysis service |
| [MTG-Jamendo Genre audio analysis](./model-analysis.md) | Implemented | Analysis progress/results shown on favorite tracks | Bundled Essentia ONNX models, Python Kafka analyzer |
| [Music search and favorites](./music.md) | Implemented | Home Deezer charts and genres (12 tracks, 10 per other section) with «Смотреть все» paginated lists, `/music` overview with 12 two-column tracks and DB artists/albums/playlists, shared nested catalog pages, search and favorites | Deezer proxy (`/music/home`, `/music/home/:section`, `/music/deezer/*`, `/music/search`), paginated library endpoints, PostgreSQL favorites/playlists, background processing |
| [Audio player](./player.md) | Implemented | Pinia player store, root `PlayerProvider`, fixed bottom bar with queue dialog, play buttons on track list covers | N/A (uses `publicUrl` from track API) |
| [Downloads (yt-dlp)](./downloads.md) | Implemented | Progress shown on favorite tracks | Python yt-dlp Kafka consumer, NestJS proxy and shared Docker volume |
| [Track processing pipeline](./track-processing.md) | Implemented | WebSocket progress, queue stats, retry action | Kafka download/analysis queues, S3 uploads, recovery, Python genre-analysis service |
| [Analysis controls (genre and text)](./analysis-controls.md) | Implemented | Per-track stop/start icon controls, stopped states | Run IDs, stale-event guards, worker cancellation |
| [Feature flags (application settings)](./feature-flags.md) | Implemented | `/settings` shadcn Data Table with search/sorting and editable rows, create/edit/delete, typed value controls | Prisma `FeatureFlag` with type, seed defaults, GET/POST/PATCH/DELETE API, auto-start flags |

## Maintaining this index

- Keep this table in sync with feature documents.
- Mark behavior as implemented only when it exists in code.
- If a feature is renamed, retain or add a redirect note rather than leaving
  stale links.
- Feature changes must update both this index and the affected feature document
  when status, contract, route, or behavior changes.
