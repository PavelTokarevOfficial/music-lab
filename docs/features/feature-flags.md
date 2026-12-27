# Feature flags (application settings)

## Purpose and scope

Store global application settings in PostgreSQL and expose them on a dedicated
settings page. The first three settings control whether newly downloaded tracks
start genre, text, and vector analyses automatically:

- `auto_start_genre_analysis` — start genre analysis automatically after download.
- `auto_start_text_analysis` — start text analysis automatically after download.
- `auto_start_vector_analysis` — start vector representation analysis
  automatically after genre analysis completes.

Turning an automatic start setting off does not remove the ability to run that
analysis manually for a specific track.

The flags page is fully manageable: admins can create, edit, and delete any
flag, including its name, description, key, type, and value.

Settings is an admin-only nested section rendered in a full-height container
with a left navigation sidebar. It has two sections: «Все треки»
(`/settings/tracks`) first and «Фичефлаги» (`/settings/feature-flags`) second,
with `/settings` redirecting to `/settings/tracks`. The all-tracks section
lists, searches, plays, analyzes, bulk-retries failed downloads, and permanently
deletes shared tracks, shows the global processing queue stats, and opens a
nested track detail page at `/settings/tracks/:deezerId`; see
[music.md](./music.md). The vector representation map now lives on Home for
all users; see [vector-analysis.md](./vector-analysis.md).

## Current behavior

- The header shows the «Настройки» link only for `ADMIN` users; it navigates to
  `/settings`. Non-admin users are redirected away from `/settings` and its
  child routes, and all `/feature-flags` and `/music/admin/*` API routes require
  an authenticated `ADMIN` token.
- The settings layout renders a full-screen container with a left sidebar
  containing «Все треки» and «Фичефлаги» links in that order and a separately
  scrolling right content pane. The «Все треки» link stays active on the nested
  `/settings/tracks/:deezerId` detail route.
- The «Фичефлаги» page renders flags with the shadcn-vue Table primitives and
  TanStack Table (`@tanstack/vue-table`). It supports search, column sorting,
  inline row editing, row deletion, and adding a new row.
- Each editable row exposes columns for name, description, key, type, and value.
  Changing the type changes the value editor:
  - `string` — text input;
  - `number` — numeric input validated as a finite number;
  - `boolean` — checkbox toggling `true` / `false`.
- The `+` / «Добавить поле» button below the table appends a new editable row.
  Saving creates the flag; cancelling removes the row.
- Editing the key renames the primary key through `PATCH /feature-flags/:key`.
  Deleting removes the row through `DELETE /feature-flags/:key`.
- Feature flags, the admin all-tracks list, and the admin track detail query are
  loaded through cached Vue Query requests; mutations patch the cached
  feature-flag list/drafts, admin list, and admin detail track, and the admin
  list reloads after permanent deletion or bulk download retry to refresh
  statuses and queue stats. Revisiting either settings section within the cache
  lifetime reuses cached data (see [request-caching.md](./request-caching.md)).
- Flag values are stored as strings. Boolean values are normalized to `true` or
  `false`; boolean consumer flags currently treat `true` and `1` as enabled and
  other values as disabled.
- The seed script and service startup insert the three default flags with type
  `boolean` and value `true` only when the `FeatureFlag` table is empty. Existing
  rows, including renamed or deleted defaults, are not overwritten on restart.
- Docker Compose runs `npm run prisma:seed` after `prisma db push`, so a fresh
  database is populated automatically.
- Automatic-start flags only affect automatic enqueueing after download or
  recovery (and, for vector analysis, after genre analysis completes). Running
  jobs are not paused when a flag is turned off, and manual per-track
  stop/start controls remain available.

## Database model

`FeatureFlag` in `back/prisma/schema.prisma`:

| Field | Type | Meaning |
| --- | --- | --- |
| `key` | `String @id` | Stable identifier, for example `auto_start_genre_analysis` |
| `name` | `String` | Display name on the settings page |
| `description` | `String` | Explanation shown on the settings page |
| `type` | `FeatureFlagType` | `STRING`, `NUMBER`, or `BOOLEAN`; API exposes lowercase values |
| `value` | `String` | Current string value; interpreted according to `type` |
| `createdAt` | `DateTime` | Creation timestamp |
| `updatedAt` | `DateTime` | Last update timestamp |

Default rows are defined in `back/prisma/seed.mjs` and
`FeatureFlagsService.DEFAULT_FEATURE_FLAGS`. The backend calls
`FeatureFlagsService.ensureDefaults()` on module initialization; it inserts the
defaults only when the table has no rows.

## API contract

Feature flag shape:
`{ key, name, description, type: "string" | "number" | "boolean", value }`.

- All feature-flag routes require authentication and role `ADMIN`; other users
  receive `403` and unauthenticated requests `401`.
- `GET /feature-flags` returns `FeatureFlag[]` ordered by `key`.
- `POST /feature-flags` with body
  `{ key, name, description?, type?, value? }` creates and returns a flag.
  Missing `type` defaults to `string`; missing `value` defaults to
  `""` / `"0"` / `"false"` for string / number / boolean.
- `PATCH /feature-flags/:key` accepts any subset of
  `{ key, name, description, type, value }`, updates and returns the flag.
  Changing `key` renames the primary key; `:key` is always the current key.
- `DELETE /feature-flags/:key` deletes the flag and returns `{ "success": true }`.
- Validation returns HTTP 400 (empty name/key, key containing whitespace,
  invalid type, non-numeric number value, non-boolean checkbox value, non-string
  value); duplicate keys return HTTP 409; unknown keys return HTTP 404.

## Frontend implementation

- API helpers and query keys: `front/src/pages/settings/api/feature-flags.ts`
- Settings state and cached query/mutation CRUD logic:
  `front/src/pages/settings/model/use-feature-flags.ts`
- Settings nested layout with left navigation:
  `front/src/pages/settings/ui/SettingsLayout.vue`
- Feature flags page and table panel:
  `front/src/pages/settings/ui/SettingsFeatureFlagsPage.vue`,
  `front/src/pages/settings/ui/FeatureFlagsPanel.vue`
- All tracks page, bulk-actions bar, and state:
  `front/src/pages/settings/ui/SettingsAllTracksPage.vue`,
  `front/src/pages/settings/ui/SettingsTracksBulkBar.vue`,
  `front/src/pages/settings/model/use-admin-tracks.ts`
- Shared track detail page with admin context support:
  `front/src/pages/music/ui/MusicTrack.vue`,
  `front/src/pages/music/model/use-track-detail.ts`,
  `front/src/pages/music/model/use-track-status.ts`
- Editable row component: `front/src/pages/settings/ui/FeatureFlagRow.vue`
- Table primitives added via shadcn-vue CLI: `front/src/shared/ui/table/`
  (`@tanstack/vue-table` dependency in `front/package.json`)
- Header gear link: `front/src/widgets/header/ui/Header.vue`
- Route `/settings`: `front/src/app/routes/index.ts`

## Backend implementation

- Module, controller, and service:
  `back/src/modules/feature-flags/feature-flags.module.ts`,
  `back/src/modules/feature-flags/feature-flags.controller.ts`,
  `back/src/modules/feature-flags/feature-flags.service.ts`
- Prisma model and enum: `back/prisma/schema.prisma` (`FeatureFlag`,
  `FeatureFlagType`)
- Seed script: `back/prisma/seed.mjs`, npm script `prisma:seed`
- Docker startup runs the seed command before starting the backend:
  `docker-compose.yml`

## Validation

```bash
cd back
npm run prisma:generate
npm run prisma:seed
npm test
npm run build

cd ../front
npm run build
```

Manual:

1. Open `/settings` using the header «Настройки» link and verify it redirects
   to `/settings/tracks`, the full-screen container shows the left navigation
   with «Все треки» first and «Фичефлаги» second.
2. Open «Все треки» and verify the global queue stats block, search, bulk
   retry-all-download-errors action, track status icons, analysis actions,
   permanent delete, and track detail links are available; return to
   «Фичефлаги» and verify all three analyses (genre, text, vector) appear in the
   table with name, description, key, type `Чекбокс`, and a checked value, and
   the left navigation active state follows the section. Open
   `/settings/tracks/:deezerId` and verify the nested detail page renders in the
   right pane with «Все треки» still active.
3. Edit a row's name, description, key, and type; save and reload the page to
   verify persistence, including renaming the key.
4. Press «Добавить поле», choose each type, verify the value control changes
   (text, number, checkbox), save, and verify the new row appears after reload.
5. Delete a field and verify it stays deleted after reloading and restarting
   the backend.
6. Change `auto_start_genre_analysis` to off and reopen the page; verify the
   checkbox is unchecked. Switch between «Фичефлаги» and «Все треки» within the
   cache lifetime and verify no duplicate list requests are sent, while edits,
   create, and delete update the table immediately.
7. Add a new favorite track while auto genre analysis is off and auto text
   analysis is on; verify the track starts with genre analysis stopped and text
   analysis running automatically.
8. Press the per-track start button for genre analysis and verify it runs even
   though automatic start is disabled.
9. Turn off `auto_start_vector_analysis`, add a track, wait for genre analysis,
   and verify vector representation stays stopped until started manually; verify
   the vector map on Home updates after vector analysis completes.

## Known limitations

- Flag values are stored as strings; the value editor validates string, finite
  number, and boolean formats, while flag consumers decide how to interpret the
  value.
- Settings are global and admin-only; there is no per-user ownership.
- Defaults are inserted only when the table is empty; deleting every flag and
  restarting the backend will recreate the three defaults.
- The frontend flag and admin-track caches live in memory per tab; external
  changes made outside the current tab may remain cached for up to the
  5-minute `staleTime`, and the cache is cleared on logout/login.
