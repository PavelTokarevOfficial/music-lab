# Application shell and navigation

## Purpose

Provide the shared page layout and navigation between the main application pages.

## Current behavior

- The application mounts one shared root component.
- `PlayerProvider` wraps the whole application (header, routed page, and
  toaster) so the global bottom audio player keeps playing across route changes
  (see [player.md](./player.md)).
- A fixed, centered, translucent header floats at the top of the viewport with
  backdrop blur and rounded pill shape. It contains icon-and-text links:
  Главная, Медиатека, and Настройки.
- The header only spans its content width rather than the full viewport. Active
  links use a solid amber background; inactive links hover with a soft amber
  tint.
- The application uses a zinc dark-gray background without shadows, with amber
  as the accent color.
- `/` renders the Home page with the global search button.
- Vue Router changes the page displayed below the header.
- Routes are lazy-loaded.
- The old Music Lab testing page and its header tab were removed.

## Routes

| URL | Page | UI behavior |
| --- | --- | --- |
| `/` | Home | Global Deezer search button |
| `/music` | Медиатека | Stats pill + search button, favorites track list and artists grid |
| `/music/artists/:id` | Artist detail | Shows an artist and saved tracks from the media library |
| `/music/tracks/:deezerId` | Track detail | Shows track status, analysis results, and lyrics; playback is handled by the global bottom player |
| `/settings` | Application settings | Lists database-backed feature flags in an editable Data Table with search, sorting, typed values, create, edit, and delete |

Old `/music/artists` and `/music/tracks` URLs redirect to `/music`.

Unknown routes use Vue Router's default behavior unless routing fallback logic
is added later.

## Frontend implementation

- App entry: `front/src/main.ts`
- App factory: `front/src/app/app.ts`
- Root component: `front/src/app/App.vue`
- Pinia registration: `front/src/app/app.ts`
- Router: `front/src/app/routes/index.ts`
- Header widget: `front/src/widgets/header/ui/Header.vue`
- Player provider widget: `front/src/widgets/player/`
- Home page: `front/src/pages/home/ui/Home.vue`
- Global theme (zinc dark gray + amber): `front/src/app/styles/style.css`
- Music page: `front/src/pages/music/ui/Music.vue`
- Track detail page: `front/src/pages/music/ui/MusicTrack.vue`
- Presentational media components: `front/src/entities/track/`,
  `front/src/entities/artist/`, `front/src/shared/ui/media-grid/`
- Settings page and Data Table: `front/src/pages/settings/ui/Settings.vue`, `front/src/pages/settings/ui/FeatureFlagsPanel.vue`, `front/src/pages/settings/ui/FeatureFlagRow.vue`
- Feature flag API helpers: `front/src/pages/settings/api/feature-flags.ts`
- Shared music search feature: `front/src/features/music-search/ui/MusicSearch.vue`

The project follows Feature-Sliced Design 2.1 with `app`, `pages`,
`entities`, `features`, `widgets`, and `shared` layers, split into `ui`,
`model`, and `api` segments, and public barrel exports for cross-slice imports.
Pages only compose and position components; presentational entity/shared
components receive data and callbacks through props and emits.

## Backend implementation

Not applicable. Navigation and page rendering are entirely frontend concerns.

## Validation

- Run `npm run build` in `front/`.
- Verify `/` renders the Home page.
- Verify the header stays fixed, centered, content-width, and blurs content
  scrolling underneath it.
- Verify that page navigation does not require a full reload.
- Start a track and verify the bottom player persists while navigating
  between pages.
- Verify the zinc gray background and amber accents across pages.
- Click the header gear icon and verify `/settings` shows the feature flag Data Table with editable rows.

## Out of scope

- Authentication and protected routes.
- 404 page.
- Browser history state beyond Vue Router's default behavior.
