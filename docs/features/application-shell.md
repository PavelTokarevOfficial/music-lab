# Application shell and navigation

## Purpose

Provide the shared page layout and navigation between the main application pages.

## Current behavior

- The application mounts one shared root component.
- `PlayerProvider` wraps the whole application (header, routed page, and
  toaster) so the global bottom audio player keeps playing across route changes
  (see [player.md](./player.md)).
- A fixed, centered, translucent header floats at the top of the viewport with
  backdrop blur and rounded pill shape. It contains text links without icons:
  Главная, Медиатека, and (for `ADMIN` users only) Настройки, plus the signed-in
  email and a logout control.
- On pages other than the main sections (`/`, `/music`, `/settings`), the
  header shows an accent-colored back-arrow link on the left. Its destination
  is defined by route `meta.backTo`; when the route also sets
  `meta.backHistory`, the arrow returns to the previous in-app history entry
  (for example, from one track to the previously opened track or album) and
  falls back to `meta.backTo` when there is no previous page. Page-level
  «← Назад ...» links are not rendered in page content anymore.
- When navigating between main and inner pages, the back-arrow slot animates
  its width with an Apple-like ease, smoothly pushing the text links and
  resizing the centered header; the arrow slides in with the slot.
  With `prefers-reduced-motion`, the slot changes instantly.
- The header only spans its content width rather than the full viewport. Active
  links use a solid amber background; inactive links hover with a soft amber
  tint; the back arrow is amber and gets a soft amber hover background.
- The application uses a zinc dark-gray background with no shadows anywhere in
  the interface, with amber as the accent color. Borders, rings, background
  tints, and color highlights provide separation and active states.
- `/` renders the Home page with the global search button, Deezer chart sections (tracks, artists, albums, charts, genres), 30-second track previews, and favorite hearts on chart tracks. Home catalog list/detail pages are nested under this parent route.
- `/music` renders the Медиатека overview, and all media-library catalog list/detail pages are nested under the `/music` parent route.
- Vue Router changes the page displayed below the header.
- Routes are lazy-loaded.
- The old Music Lab testing page and its header tab were removed.

## Routes

| URL | Page | UI behavior |
| --- | --- | --- |
| `/login` | Login | Email/password sign-in form; header is hidden |
| `/` | Home | Global Deezer search button, Deezer chart sections (12 tracks, 10 artists/albums/charts/genres), section «Смотреть все» links, track preview playback and add-to-favorites |
| `/tracks` | Home tracks list | Deezer chart tracks with preview play/pause, hearts, paginated loading on scroll |
| `/artists` | Home artists list | Deezer chart artists with paginated loading on scroll |
| `/artists/:id` | Home artist detail | Deezer artist and top tracks with preview playback and hearts |
| `/albums` | Home albums list | Deezer chart albums with paginated loading on scroll |
| `/albums/:id` | Home album detail | Deezer album metadata and tracks with preview playback and hearts |
| `/charts` | Home charts list | Deezer chart playlists with paginated loading on scroll |
| `/charts/:id` | Home chart detail | Deezer playlist tracks with preview playback, hearts, and add/remove from Медиатека |
| `/genres` | Home genres list | Deezer genres with paginated loading on scroll |
| `/genres/:id` | Home genre detail | Deezer genre metadata, top tracks with preview playback and hearts, and genre artists |
| `/music` | Медиатека | Stats pill + search button, 12 favorite tracks in two columns, artists/albums/playlists previews with «Смотреть все» links |
| `/music/tracks` | Library tracks list | Paginated favorite tracks in two columns with status icons, remove and play controls |
| `/music/tracks/:deezerId` | Track detail | Cover hero with play/pause and cover-derived palette, track metadata, status trace, analysis results, and lyrics; playback is handled by the global bottom player |
| `/music/artists` | Library artists list | Paginated favorite artists with remove controls |
| `/music/artists/:id` | Library artist detail | Shows an artist and saved tracks from the media library |
| `/music/albums` | Library albums list | Paginated albums derived from saved tracks |
| `/music/albums/:albumId` | Library album detail | Shows album metadata and its saved tracks from the media library |
| `/music/playlists` | Library playlists list | Paginated saved playlists from PostgreSQL |
| `/music/playlists/:deezerId` | Library playlist detail | Shows a saved playlist and its Deezer track data |
| `/settings` | Application settings (admin only) | Lists database-backed feature flags in an editable Data Table with search, sorting, typed values, create, edit, and delete, followed by the vector representation map/chart panel |

Home routes are children of `/` and Медиатека routes are children of `/music`;
the same catalog list/detail pages are reused with a `source` prop that selects
Deezer or PostgreSQL data.

Unknown routes use Vue Router's default behavior unless routing fallback logic
is added later.

## Frontend implementation

- App entry: `front/src/main.ts`
- App factory: `front/src/app/app.ts`
- Root component: `front/src/app/App.vue`
- Pinia registration: `front/src/app/app.ts`
- Router with `meta.backTo` parent targets for the header back arrow:
  `front/src/app/routes/index.ts`
- Header widget: `front/src/widgets/header/ui/Header.vue`
- Auth store and login page: `front/src/features/auth/`, `front/src/pages/login/`
- Player provider widget: `front/src/widgets/player/`
- Home page: `front/src/pages/home/ui/Home.vue`,
  `front/src/pages/home/ui/HomeLayout.vue`,
  `front/src/pages/home/model/use-home.ts`
- Global theme (zinc dark gray + amber): `front/src/app/styles/style.css`
- Music pages: `front/src/pages/music/ui/Music.vue`,
  `MusicLayout.vue`, shared catalog list/detail pages
  (`MediaTracksPage.vue`, `MediaArtistsPage.vue`, `MediaArtistPage.vue`,
  `MediaAlbumsPage.vue`, `MediaAlbumPage.vue`, `MediaPlaylistsPage.vue`,
  `MediaPlaylistPage.vue`), Home-only genre pages (`MediaGenresPage.vue`,
  `MediaGenrePage.vue`), `CatalogListShell.vue`, `MediaDetailHeader.vue`
- Track detail page: `front/src/pages/music/ui/MusicTrack.vue`,
  `TrackInfoPanel.vue`, and `front/src/pages/music/model/use-cover-palette.ts`
- Presentational media components: `front/src/entities/track/`,
  `front/src/entities/artist/`, `front/src/shared/ui/media-grid/`
- Paginated/infinite scroll helpers: `front/src/shared/lib/use-paginated-list.ts`,
  `front/src/shared/lib/use-infinite-scroll.ts`
- Settings page and Data Table: `front/src/pages/settings/ui/Settings.vue`, `front/src/pages/settings/ui/FeatureFlagsPanel.vue`, `front/src/pages/settings/ui/FeatureFlagRow.vue`
- Vector representation panel and chart: `front/src/pages/settings/ui/VectorRepresentationPanel.vue`, `front/src/pages/settings/ui/VectorMapChart.vue`, `front/src/pages/settings/model/use-vector-map.ts`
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
- Verify `/` renders the Home page and its section items respect 12/10 limits.
- Verify navigating from Home to an artist/album/chart/genre uses child routes
  under `/`, while navigating from Медиатека uses routes under `/music`.
- Verify list pages load additional items while scrolling and show retry on
  errors.
- Verify the header stays fixed, centered, content-width, and blurs content
  scrolling underneath it.
- Verify the accent back-arrow link appears in the header on catalog list and
  detail pages (including track detail), is absent on `/`, `/music`, and
  `/settings`, and navigates to the expected parent route from `meta.backTo`.
  On track detail pages, verify navigating from one track to another and
  clicking the back arrow returns to the previously opened track, while a
  direct entry without in-app history falls back to `/music`.
  Verify the header width and text links animate smoothly when the arrow
  appears or disappears between main and inner pages. Verify no page renders a
  «← Назад ...» link in its content.
- Verify that page navigation does not require a full reload.
- Start a track and verify the bottom player persists while navigating
  between pages.
- Verify the zinc gray background and amber accents across pages.
- Click the «Настройки» header link and verify `/settings` shows the feature flag Data Table with editable rows and the vector representation map panel below it.

## Out of scope

- Authentication and protected routes.
- 404 page.
- Browser history state beyond Vue Router's default behavior.
