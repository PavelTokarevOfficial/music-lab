# Feature documentation

This index describes product behavior. Implementation details live in the
frontend and backend instruction documents, while feature documents describe
the behavior and contract across both sides.

## Features

| Feature | Status | Frontend | Backend |
| --- | --- | --- | --- |
| [Application shell and navigation](./application-shell.md) | Implemented | Vue Router and shared header, `/` redirects to `/music` | N/A |
| [Docker Compose and Prisma](./docker-prisma.md) | Implemented | Nginx and Docker service | Prisma, PostgreSQL, Kafka, S3/MinIO, Python genre-analysis service |
| [MTG-Jamendo Genre audio analysis](./model-analysis.md) | Implemented | Analysis progress/results shown on favorite tracks | Bundled Essentia ONNX models, Python Kafka analyzer |
| [Music search and favorites](./music.md) | Implemented | `/music` unified Deezer search and favorites | Deezer proxy, PostgreSQL favorites, background processing |
| [Downloads (yt-dlp)](./downloads.md) | Implemented | Progress shown on favorite tracks | Python yt-dlp Kafka consumer, NestJS proxy and shared Docker volume |
| [Track processing pipeline](./track-processing.md) | Implemented | WebSocket progress, queue stats, retry action | Kafka download/analysis queues, S3 uploads, recovery, Python genre-analysis service |

## Maintaining this index

- Keep this table in sync with feature documents.
- Mark behavior as implemented only when it exists in code.
- If a feature is renamed, retain or add a redirect note rather than leaving
  stale links.
- Feature changes must update both this index and the affected feature document
  when status, contract, route, or behavior changes.
