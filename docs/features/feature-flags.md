# Feature flags (application settings)

## Purpose and scope

Store global application settings in PostgreSQL and expose them on a dedicated
settings page. The first two settings control whether newly downloaded tracks
start genre and text analysis automatically:

- `auto_start_genre_analysis` — start genre analysis automatically after download.
- `auto_start_text_analysis` — start text analysis automatically after download.

Turning an automatic start setting off does not remove the ability to run that
analysis manually for a specific track.

The settings page is fully manageable: users can create, edit, and delete any
flag, including its name, description, key, type, and value.

## Current behavior

- The header shows a settings gear icon on the right side. It navigates to
  `/settings`.
- The settings page renders flags with the shadcn-vue Table primitives and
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
- Flag values are stored as strings. Boolean values are normalized to `true` or
  `false`; boolean consumer flags currently treat `true` and `1` as enabled and
  other values as disabled.
- The seed script and service startup insert the two default flags with type
  `boolean` and value `true` only when the `FeatureFlag` table is empty. Existing
  rows, including renamed or deleted defaults, are not overwritten on restart.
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

- API helpers: `front/src/pages/settings/api/feature-flags.ts`
- Settings state and CRUD logic: `front/src/pages/settings/model/use-feature-flags.ts`
- Settings page layout: `front/src/pages/settings/ui/Settings.vue`
- Feature flags table panel: `front/src/pages/settings/ui/FeatureFlagsPanel.vue`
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

1. Open `/settings` using the header gear icon and verify both analyses appear
   in the table with name, description, key, type `Чекбокс`, and a checkbox
   value.
2. Edit a row's name, description, key, and type; save and reload the page to
   verify persistence, including renaming the key.
3. Press «Добавить поле», choose each type, verify the value control changes
   (text, number, checkbox), save, and verify the new row appears after reload.
4. Delete a field and verify it stays deleted after reloading and restarting
   the backend.
5. Change `auto_start_genre_analysis` to off and reopen the page; verify the
   checkbox is unchecked.
6. Add a new favorite track while auto genre analysis is off and auto text
   analysis is on; verify the track starts with genre analysis stopped and text
   analysis running automatically.
7. Press the per-track start button for genre analysis and verify it runs even
   though automatic start is disabled.

## Known limitations

- Flag values are stored as strings; the value editor validates string, finite
  number, and boolean formats, while flag consumers decide how to interpret the
  value.
- Settings are global; there is no authentication or per-user ownership.
- Defaults are inserted only when the table is empty; deleting every flag and
  restarting the backend will recreate the two defaults.
