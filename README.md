# music-lab

Music Lab is a small full-stack TypeScript application with a Vue 3 frontend
and a NestJS backend.

## Repository layout

- `front/` - Vue 3, Vite, and TypeScript client.
- `back/` - NestJS API.
- `back/src/infrastructure/` - Prisma database and S3/MinIO infrastructure services.
- `back/src/modules/` - application feature modules.
- `docs/features/` - feature specifications shared by frontend and backend.
- `AGENTS.md` - entry point for AI agents working in this repository.

## Local development

```bash
# Terminal 1
cd back
npm install
npm run start:dev

# Terminal 2
cd front
npm install
npm run dev
```

The frontend runs with Vite and calls the API at `http://localhost:3000`.
Background track processing requires a Kafka broker at `KAFKA_BROKERS`
(default `localhost:9092`); the downloader and analyzer worker consume jobs from
Kafka. Run the analyzer worker in a separate terminal:

```bash
cd back
npm run start:worker:dev
```

## Docker Compose

Start the frontend, backend, analyzer workers (genre, text, and vector),
downloader, PostgreSQL, Kafka, and S3-compatible storage with one command:

```bash
docker compose --profile manual up --build
```

The services are available at:

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:3000`
- PostgreSQL: `localhost:5432`
- Kafka (Redpanda): `localhost:9092`
- S3 API (MinIO): `http://localhost:9000`
- MinIO Console: `http://localhost:9001`

The backend creates the `music-lab` bucket automatically on startup.

S3 credentials:

- Access key: `minioadmin`
- Secret key: `minioadmin`
- Bucket: `music-lab`

Stop and remove containers:

```bash
docker compose down
```

To also remove the PostgreSQL and S3 volumes:

```bash
docker compose down -v
```

## Prisma CLI

Run Prisma commands from `back/`:

```bash
cd back
npm run prisma:generate
npm run prisma:push
npm run prisma:migrate -- --name init
npm run prisma:migrate:deploy
npm run prisma:studio
npm run prisma:reset
```

The local database URL is:

```text
postgresql://music_lab:music_lab@localhost:5432/music_lab
```

## Documentation

- [AI agent instructions](./AGENTS.md)
- [Feature index](./docs/features/README.md)
- [Frontend documentation](./front/AGENTS.md)
- [Backend documentation](./back/AGENTS.md)