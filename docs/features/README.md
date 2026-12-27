# Feature documentation

This index describes product behavior. Implementation details live in the
frontend and backend instruction documents, while feature documents describe
the behavior and contract across both sides.

## Features

| Feature | Status | Frontend | Backend |
| --- | --- | --- | --- |
| [Application shell and navigation](./application-shell.md) | Implemented | Vue Router with nested Home (`/`), Медиатека (`/music`) and admin Settings (`/settings`) routes, fixed floating glass header with text links, user icon → `/profile`, context back arrow, subtle scroll-to-top button after one screen, zinc gray + amber theme | N/A |
| [Frontend request caching](./request-caching.md) | Implemented | Shared `@tanstack/vue-query` cache with stale/gc defaults, cached pagination and mutations, global WebSocket cache patching, auth-driven cache reset | N/A (consumes existing API and WebSocket contracts) |
| [Docker Compose and Prisma](./docker-prisma.md) | Implemented | Nginx and Docker service | Prisma, PostgreSQL, Kafka, S3/MinIO, Python genre-analysis and vector-analysis worker |
| [MTG-Jamendo Genre audio analysis](./model-analysis.md) | Implemented | Analysis progress/results shown on favorite tracks | Bundled Essentia ONNX models, Python Kafka analyzer |
| [Vector representation analysis and map](./vector-analysis.md) | Implemented | Home «Векторное представление треков» Chart.js point map for all users, per-track vector stage icon/controls | Discogs-EffNet averaged embeddings via Python Kafka worker, `GET /music/vector-map` PCA/cosine projection |
| [Authentication and access control](./auth.md) | Implemented | Login page, auth store, token refresh in the API client, route guards, header user-icon link to `/profile`, logout on profile, admin-only settings, session-scoped query cache reset | JWT access/refresh tokens, `User`/`RefreshToken` roles, seeded accounts, per-request auth and role guards, authenticated WebSocket updates |
| [Music search and favorites](./music.md) | Implemented | Home Deezer charts, genres and vector map (12 tracks, 10 per other section) with «Смотреть все» cached paginated lists, `/music` overview with 12 two-column tracks and DB artists/albums/playlists, shared nested catalog pages, cached search and per-user favorites, mutation/realtime cache updates | Deezer proxy (`/music/home`, `/music/home/:section`, `/music/deezer/*`, `/music/search`), authenticated user-scoped library endpoints, shared PostgreSQL track catalog with per-user track links, admin all-tracks management, background processing |
| [Audio player](./player.md) | Implemented | Pinia player store, root `PlayerProvider`, fixed bottom bar with queue dialog, play buttons on track list covers | N/A (uses `publicUrl` from track API) |
| [Downloads (yt-dlp)](./downloads.md) | Implemented | Progress shown on favorite tracks | Python yt-dlp Kafka consumer, NestJS proxy and shared Docker volume |
| [Track processing pipeline](./track-processing.md) | Implemented | WebSocket progress, admin queue stats, retry action | Kafka download/analysis queues, S3 uploads, recovery, Python genre-analysis, text-analysis, and vector-analysis services |
| [Analysis controls (genre, text and vector)](./analysis-controls.md) | Implemented | Per-track stop/start/reset icon controls, clickable status icons and download retry, admin global track controls, stopped states | Run IDs, stale-event guards, worker cancellation, admin shared-track control routes |
| [Feature flags (application settings)](./feature-flags.md) | Implemented | Admin-only full-screen `/settings` with left navigation (Все треки first, then Фичефлаги), cached feature flags shadcn Data Table with search/sorting and editable rows, create/edit/delete, typed value controls, cached all-tracks search/list/actions, bulk retry of failed downloads, nested admin track detail, and queue stats | Admin-only Prisma `FeatureFlag` with type, seed defaults, GET/POST/PATCH/DELETE API, auto-start flags, admin shared-track detail/retry/list API |

## Maintaining this index

- Keep this table in sync with feature documents.
- Mark behavior as implemented only when it exists in code.
- If a feature is renamed, retain or add a redirect note rather than leaving
  stale links.
- Feature changes must update both this index and the affected feature document
  when status, contract, route, or behavior changes.
