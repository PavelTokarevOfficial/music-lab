# Feature flags (application settings)

## Purpose and scope

Store global application settings in PostgreSQL and expose them on a dedicated
settings page. The first two settings control whether newly downloaded tracks
start genre and text analysis automatically:

- `auto_start_genre_analysis` — start genre analysis automatically after download.
- `auto_start_text_analysis` — start text analysis automatically after download.

Turning an automatic start setting off does not remove the ability to run that
analysis manually for a specific track.

## Current behavior

- The header shows a settings gear icon on the right side. It navigates to
  `/settings`.
- The settings page lists every feature flag from the database with its name,
  description, key, and a string value input. Changes are saved with `PATCH
  /feature-flags/:key`.
- The flag value is stored as a string so future flags can use different
  conditions. Boolean consumer flags currently treat `true` and `1` as enabled;
  other values are disabled.
- The seed and service startup insert the two default flags with value `true`
  when they are missing. Existing values are not overwritten on restart.
- Docker Compose runs `npm run prisma:seed` after `prisma db push`, so a fresh
  database is populated automatically.
- Automatic-start flags only affect automatic enqueueing after download or
  recovery. Running jobs are not paused when a flag is turned off, and manual
  per-track stop/start controls remain available.

## Database model

`FeatureFlag` in `back/prisma/schema.prisma`:

| Field | Type | Meaning |
| --- | --- | --- |
| `key` | `String @id` | Stable identifier, for example `auto_start_genre_analysis` |
| `name` | `String` | Display name on the settings page |
| `description` | `String` | Explanation shown under the name |
| `value` | `String` | Current string value |
| `createdAt` | `DateTime` | Creation timestamp |
| `updatedAt` | `DateTime` | Last update timestamp |

Default rows are defined in `back/prisma/seed.mjs`. The backend also calls
`FeatureFlagsService.ensureDefaults()` on module initialization, which upserts
missing defaults.

## API contract

- `GET /feature-flags` returns
  `Array<{ key, name, description, value }>` ordered by `key`.
- `PATCH /feature-flags/:key` with body `{ "value": "<string>" }` updates and
  returns `{ key, name, description, value }`.
- A non-string `value` returns HTTP 400; an unknown key returns HTTP 404.

## Frontend implementation

- API helpers: `front/src/shared/lib/feature-flags.ts`
- Settings page: `front/src/pages/settings/ui/Settings.vue`
- Header gear link: `front/src/widgets/header/ui/Header.vue`
- Route `/settings`: `front/src/app/providers/router/index.ts`

## Backend implementation

- Module, controller, and service:
  `back/src/modules/feature-flags/feature-flags.module.ts`,
  `back/src/modules/feature-flags/feature-flags.controller.ts`,
  `back/src/modules/feature-flags/feature-flags.service.ts`
- Prisma model: `back/prisma/schema.prisma` (`FeatureFlag`)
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

1. Open `/settings` using the header gear icon and verify both analyses appear
   with name, description, and value.
2. Change `auto_start_genre_analysis` to `false` and reopen the page; verify the
   value persists.
3. Add a new favorite track while auto genre analysis is off and auto text
   analysis is on; verify the track starts with genre analysis stopped and text
   analysis running automatically.
4. Press the per-track start button for genre analysis and verify it runs even
   though automatic start is disabled.

## Known limitations

- Flag values are stored as arbitrary strings; the current consumers only
  interpret `true`/`1` as enabled.
- Settings are global; there is no authentication or per-user ownership.
- There is no create/delete UI for flags; the two defaults are managed in code
  and seed script.
