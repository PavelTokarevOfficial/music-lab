# Application shell and navigation

## Purpose

Provide the shared page layout and navigation between the main application pages.

## Current behavior

- The application mounts one shared root component.
- A persistent header links to Music on the left and shows a settings gear icon on the right that opens `/settings`.
- `/` redirects to `/music`.
- Vue Router changes the page displayed below the header.
- Routes are lazy-loaded.
- The old Music Lab testing page and its header tab were removed.

## Routes

| URL | Page | UI behavior |
| --- | --- | --- |
| `/` | Redirect | Redirects to `/music` |
| `/music` | Music | Searches Deezer and manages artist/track favorites |
| `/music/artists` | Favorite artists | Lists favorite artists |
| `/music/tracks` | Favorite tracks | Lists favorite tracks with background download/analysis progress |
| `/music/artists/:id` | Artist detail | Shows an artist and saved tracks from the media library |
| `/settings` | Application settings | Lists database-backed feature flags in an editable Data Table with search, sorting, typed values, create, edit, and delete |

Unknown routes use Vue Router's default behavior unless routing fallback logic
is added later.

## Frontend implementation

- App entry: `front/src/main.ts`
- App factory: `front/src/app/app.ts`
- Root component: `front/src/app/ui/App.vue`
- Router: `front/src/app/providers/router/index.ts`
- Header widget: `front/src/widgets/header/ui/Header.vue`
- Music page: `front/src/pages/music/ui/Music.vue`
- Settings page and Data Table: `front/src/pages/settings/ui/Settings.vue`, `front/src/pages/settings/ui/FeatureFlagRow.vue`
- Feature flag API helpers: `front/src/shared/lib/feature-flags.ts`

The project follows Feature-Sliced-style directories (`app`, `pages`,
`widgets`) and public barrel exports where those exports already exist.

## Backend implementation

Not applicable. Navigation and page rendering are entirely frontend concerns.

## Validation

- Run `npm run build` in `front/`.
- Verify navigation to `/` redirects to `/music`.
- Verify that page navigation does not require a full reload.
- Click the header gear icon and verify `/settings` shows the feature flag Data Table with editable rows.

## Out of scope

- Authentication and protected routes.
- 404 page.
- Browser history state beyond Vue Router's default behavior.
