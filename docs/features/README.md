# Feature documentation

This index describes product behavior. Implementation details live in the
frontend and backend instruction documents, while feature documents describe
the behavior and contract across both sides.

## Features

| Feature | Status | Frontend | Backend |
| --- | --- | --- | --- |
| [Application shell and navigation](./application-shell.md) | Implemented | Vue Router and shared header | N/A |
| [Ping/Pong](./ping-pong.md) | Implemented | Fetches `/ping` on Home mount | `GET /ping` |
| [Docker Compose and Prisma](./docker-prisma.md) | Implemented | Nginx and Docker service | Prisma, PostgreSQL, and S3/MinIO |
| [MTG-Jamendo Genre audio analysis](./model-analysis.md) | Implemented | `/` single-model audio analysis page | Bundled Essentia ONNX pipeline, S3 uploads, analysis jobs |
| [Music search and favorites](./music.md) | Implemented | `/music` unified Deezer search and favorites | Deezer proxy and PostgreSQL favorites |
| [Downloads (yt-dlp)](./downloads.md) | Implemented | N/A (API-only) | Python yt-dlp service and NestJS proxy with shared Docker volume |

## Maintaining this index

- Keep this table in sync with feature documents.
- Mark behavior as implemented only when it exists in code.
- If a feature is renamed, retain or add a redirect note rather than leaving
  stale links.
- Feature changes must update both this index and the affected feature document
  when status, contract, route, or behavior changes.
