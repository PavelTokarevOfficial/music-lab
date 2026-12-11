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
| [AI model management and audio analysis](./model-analysis.md) | Implemented | `/` testing page and `/models` management page | Static catalog, model downloads, S3 uploads, ONNX analysis jobs |

## Maintaining this index

- Keep this table in sync with feature documents.
- Mark behavior as implemented only when it exists in code.
- If a feature is renamed, retain or add a redirect note rather than leaving
  stale links.
- Feature changes must update both this index and the affected feature document
  when status, contract, route, or behavior changes.
