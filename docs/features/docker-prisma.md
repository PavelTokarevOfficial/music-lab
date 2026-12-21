# Docker Compose and Prisma

## Purpose

Provide one-command local startup for the frontend, backend, Python genre-analysis service,
PostgreSQL database, Kafka broker, Python track-downloader service, and S3-compatible object
storage via MinIO, plus a reusable Prisma setup.

## Current behavior

- `docker compose up --build` builds and starts PostgreSQL, MinIO, Kafka
  (Redpanda), a Kafka topic initializer, NestJS, the Python genre-analysis service, the Python
  downloader, and the Vite development frontend.
- PostgreSQL and Kafka wait for health checks before dependent services start.
- `kafka-init` creates the download/analysis topics before the backend,
  analyzer, and downloader start.
- PostgreSQL and MinIO are declared in the root `docker-compose.yml`.
- The `music-lab` bucket is created by the backend on startup.
- The backend applies the Prisma schema with `prisma db push` and runs
  `npm run prisma:seed` to insert default feature flags when the table is empty
  before listening.
- The frontend source is bind-mounted into the Vite container; edits are applied
  with HMR without rebuilding the image. On startup the container runs
  `npm install` so dependency changes are picked up, `node_modules` stays in a
  Docker volume, and Vite polls for changes so edits are detected through Docker
  mounts.
- Backend source is bind-mounted and its `node_modules` stays in a shared Docker
  volume.
- Vite proxies `/api` requests (removing the prefix) and Socket.IO websocket
  traffic to the backend container.
- The frontend calls the backend through `/api` in Docker.
- Development containers mount backend and frontend source directories.
- The backend runs `npm run start:dev` with polling filesystem watchers and
  owns the development TypeScript build into `dist/`.
- The Python genre-analysis service is built from `genre-analysis/`, runs as an independent Kafka
  consumer, installs system FFmpeg for audio decoding, and exposes internal
  control endpoints used by the backend for cancellation; the backend exposes
  the job-state check endpoint used by workers.
- The MTG-Jamendo model directory is mounted read-only into the analyzer.
- Local frontend development continues to use `VITE_API_URL` or
  `http://localhost:3000`.
- The Python FastAPI `downloader` service runs yt-dlp and consumes Kafka
  download jobs. It is built from `track-downloader/` (`python:3.12-slim`), exposes
  port `8000` only inside the Docker network (no published ports), and waits for
  its health check before the backend starts.
- `downloader` and `back` share the `music_lab_downloads` volume at
  `/data/downloads`; the backend reaches the HTTP service as
  `http://downloader:8000` via `DOWNLOADER_URL`.

## API contract

No new HTTP endpoints are added by Docker Compose. The application API contract
is documented in the music, downloads, and track-processing feature documents.

## Frontend implementation

- Docker image: `front/Dockerfile` (`development` target in Compose,
  `runtime` target for production builds)
- Nginx reverse proxy: `front/nginx.conf` (production image)
- API URL: `VITE_API_URL`
- Docker Compose service: `front`

## Backend implementation

- Prisma schema: `back/prisma/schema.prisma`
- Infrastructure module: `back/src/infrastructure/infrastructure.module.ts`
- Kafka module and service: `back/src/infrastructure/kafka/`
- Prisma service: `back/src/infrastructure/prisma/prisma.service.ts`
- Prisma module: `back/src/infrastructure/prisma/prisma.module.ts`
- S3 configuration service: `back/src/infrastructure/s3/s3.service.ts`
- S3 module: `back/src/infrastructure/s3/s3.module.ts`
- Docker image: `back/Dockerfile`
- Docker Compose services: `back`, `genre-analysis`, `track-downloader`,
  `text-analysis`, `kafka`, `kafka-init`, `kafka-ui`
- Prisma schema: `back/prisma/schema.prisma` (`FavoriteTrack`,
  `TrackProcessingStatus` including `STOPPED`, and `FeatureFlag` defaults).
- Feature flag seed: `back/prisma/seed.mjs` (`npm run prisma:seed`).

The backend uses `DATABASE_URL` and exposes PostgreSQL port `5432`.

Kafka UI:

- Web interface: `http://localhost:8080`
- Cluster name: `local`
- Bootstrap server inside Compose: `kafka:9092`
- Kafka UI is provided by the `kafka-ui` Compose service.

S3/MinIO settings:

- API: `http://localhost:9000`
- Console: `http://localhost:9001`
- Access key: `minioadmin`
- Secret key: `minioadmin`
- Bucket: `music-lab`

Backend environment variables:

- `S3_ENDPOINT`
- `S3_PUBLIC_ENDPOINT`
- `S3_REGION`
- `S3_ACCESS_KEY`
- `S3_SECRET_KEY`
- `S3_BUCKET`
- `KAFKA_BROKERS`
- `DOWNLOADS_DIR`
- `TRACK_DOWNLOADER_URL` / `DOWNLOADER_URL`
- `GENRE_ANALYSIS_URL` (Compose: `http://genre-analysis:8000`)
- `TEXT_ANALYSIS_URL` (Compose: `http://text-analysis:8000`)
- `INTERNAL_SERVICE_TOKEN`

Analyzer environment variables:

- `KAFKA_BROKERS`
- `MODELS_DIR`
- `ANALYSIS_CONCURRENCY`
- S3 settings
- `BACKEND_URL` (Compose: `http://back:3000`) for analysis-state checks
- `INTERNAL_SERVICE_TOKEN` for backend/worker control calls
- Text analysis also uses `BACKEND_CALLBACK_URL`, `INTERNAL_SERVICE_TOKEN`,
  `WHISPER_MODEL`, and `WHISPER_THREADS`.

The MTG-Jamendo ONNX graphs and Essentia metadata are bundled in the Python
analyzer image under `genre-analysis/models/mtg-jamendo`.

## Validation

```bash
docker compose up --build
curl http://localhost:3000/
curl http://localhost:5173/api/
```

After startup, frontend source edits under `front/` trigger Vite HMR; dependency
or Docker configuration changes still require rebuilding the affected image.

Prisma CLI commands:

```bash
cd back
npm run prisma:generate
npm run prisma:push
npm run prisma:seed
npm run prisma:migrate -- --name init
npm run prisma:migrate:deploy
npm run prisma:studio
npm run prisma:reset
```

## Known limitations

- Docker startup uses `prisma db push`; use migrations for evolving production schemas.
- Prisma stores favorite artists, favorite tracks (including download and
  analysis state/results on `FavoriteTrack`), and global feature flags. The ML
  model weights are bundled files, not database records.
- PostgreSQL and Kafka credentials are development-only defaults.
- Kafka runs as a single Redpanda node in Compose; production deployments should
  use a replicated broker cluster.
