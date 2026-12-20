# Docker Compose and Prisma

## Purpose

Provide one-command local startup for the frontend, backend, PostgreSQL
database, and S3-compatible object storage via MinIO, plus a reusable
Prisma setup.

## Current behavior

- `docker compose up --build` builds and starts PostgreSQL, MinIO, NestJS, and
  the Vite development frontend.
- PostgreSQL waits for a health check before the backend starts.
- PostgreSQL and MinIO are declared in the root `docker-compose.yml`.
- The `music-lab` bucket is created manually in MinIO Console on first setup.
- The backend applies the Prisma schema with `prisma db push` before listening.
- The frontend source is bind-mounted into the Vite container; edits are applied
  with HMR without rebuilding the image. `node_modules` stays in a Docker
  volume, and Vite polls for changes so edits are detected through Docker mounts.
- Vite proxies `/api` requests (removing the prefix) and Socket.IO websocket
  traffic to the backend container.
- The frontend calls the backend through `/api` in Docker.
- Development containers mount backend and frontend source directories.
- The backend runs `npm run start:dev` with polling filesystem watchers.
- Backend Docker stages install system FFmpeg for audio decoding. The analysis
  runtime prefers `ffmpeg-static` when present and falls back to `ffmpeg`.
- Local frontend development continues to use `VITE_API_URL` or
  `http://localhost:3000`.
- The Python FastAPI `downloader` service runs yt-dlp and is built from
  `downloader/` (`python:3.12-slim`), exposes port `8000` only inside the
  Docker network (no published ports), and waits for its health check before
  the backend starts.
- `downloader` and `back` share the `music_lab_downloads` volume at
  `/data/downloads`; the backend reaches the service as
  `http://downloader:8000` via `DOWNLOADER_URL`.

## API contract

No new HTTP endpoints are added. Existing `/ping` behavior is unchanged.

## Frontend implementation

- Docker image: `front/Dockerfile` (`development` target in Compose,
  `runtime` target for production builds)
- Nginx reverse proxy: `front/nginx.conf` (production image)
- API URL: `VITE_API_URL`
- Docker Compose service: `front`

## Backend implementation

- Prisma schema: `back/prisma/schema.prisma`
- Infrastructure module: `back/src/infrastructure/infrastructure.module.ts`
- Prisma service: `back/src/infrastructure/prisma/prisma.service.ts`
- Prisma module: `back/src/infrastructure/prisma/prisma.module.ts`
- S3 configuration service: `back/src/infrastructure/s3/s3.service.ts`
- S3 module: `back/src/infrastructure/s3/s3.module.ts`
- Docker image: `back/Dockerfile`
- Docker Compose service: `back`

The backend uses `DATABASE_URL` and exposes PostgreSQL port `5432`.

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

The single MTG-Jamendo ONNX model and its Essentia metadata are bundled into the
backend image from `back/models/mtg-jamendo`; they are not stored in a separate
Docker volume.

## Validation

```bash
docker compose up --build
curl http://localhost:3000/ping
curl http://localhost:5173/api/ping
```

After startup, frontend source edits under `front/` trigger Vite HMR; dependency
or Docker configuration changes still require rebuilding the affected image.

Prisma CLI commands:

```bash
cd back
npm run prisma:generate
npm run prisma:push
npm run prisma:migrate -- --name init
npm run prisma:migrate:deploy
npm run prisma:studio
npm run prisma:reset
```

## Known limitations

- Docker startup uses `prisma db push`; use migrations for evolving production schemas.
- Prisma stores uploaded files, analysis jobs, and analysis results. The ML
  model weights are bundled files, not database records.
- PostgreSQL credentials are development-only defaults.
