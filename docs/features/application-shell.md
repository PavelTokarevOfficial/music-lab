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
  Главная, Медиатека, and (for `ADMIN` users only) Настройки, plus an
  icon-only user button (round `UserRound` icon, no email) that navigates to
  `/profile`. Logout lives on the profile page, not in the header.
- On pages other than the main sections (`/`, `/music`, `/settings`), including
  `/profile`, the header shows an accent-colored back-arrow link on the left. Its destination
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
- `/` renders the Home page with the global search button, the «Векторное
  представление треков» map panel as the first content block (available to all
  authenticated users), Deezer chart sections (tracks, artists, albums, charts,
  genres), 30-second track previews, and favorite hearts on chart tracks. Home
  catalog list/detail pages are nested under this parent route.
- `/music` renders the Медиатека overview, and all media-library catalog list/detail pages are nested under the `/music` parent route.
- `/profile` renders a basic user card (avatar icon, email, role) with a
  «Выйти» logout button.
- `/settings` is an admin-only nested section rendered in a full-height
  full-screen container with a left navigation sidebar. The sidebar contains
  «Все треки» (`/settings/tracks`) first and «Фичефлаги»
  (`/settings/feature-flags`) second; `/settings` redirects to
  `/settings/tracks`, and the «Все треки» item stays active on its nested track
  detail route. The right content pane scrolls independently inside the
  container and smoothly scrolls to top when the selected section changes.
- Navigating forward to another page smooth-scrolls the window to top
  (`prefers-reduced-motion` makes it instant). Navigating back via browser
  history, the header back arrow, or `router.back()` restores the previous
  scroll position for the target page instead; restoration keeps retrying as
  asynchronously loaded page content grows, and stops if the user scrolls or
  after a short timeout. The initial page load always starts at top.
- After the window is scrolled by at least one viewport height, a subtle
  scroll-to-top icon button appears in the bottom-right corner above the global
  player bar. It uses muted zinc styling without the amber accent so it stays
  unobtrusive, and smooth-scrolls to top (`prefers-reduced-motion` makes it
  instant). The same button works inside the independently scrolling settings
  content pane.
- Vue Router changes the page displayed below the header.
- Routes are lazy-loaded.
- API data is cached in memory through `@tanstack/vue-query` (see
  [request-caching.md](./request-caching.md)), so navigating between pages
  within `staleTime` reuses cached data instead of repeating requests. The
  cache is cleared on login/logout/session loss, and global realtime updates
  patch cached music data directly.
- The old Music Lab testing page and its header tab were removed.

## Routes

| URL | Page | UI behavior |
| --- | --- | --- |
| `/login` | Login | Email/password sign-in form; header is hidden |
| `/` | Home | Global Deezer search button, vector representation map panel as the first block, Deezer chart sections (12 tracks, 10 artists/albums/charts/genres), section «Смотреть все» links, track preview playback and add-to-favorites |
| `/profile` | Profile | Basic user card with avatar icon, email, role, and logout button |
| `/tracks` | Home tracks list | Deezer chart tracks with preview play/pause, hearts, paginated loading on scroll |
| `/artists` | Home artists list | Deezer chart artists with paginated loading on scroll |
| `/artists/:id` | Home artist detail | Added tracks, Deezer top tracks, and clickable albums; each section limited to 6 with an in-place show-all toggle |
| `/albums` | Home albums list | Deezer chart albums with paginated loading on scroll |
| `/albums/:id` | Home album detail | Deezer album metadata and tracks with preview playback and hearts |
| `/charts` | Home charts list | Deezer chart playlists with paginated loading on scroll |
| `/charts/:id` | Home chart detail | Deezer playlist tracks with preview playback, hearts, and add/remove from Медиатека |
| `/genres` | Home genres list | Deezer genres with paginated loading on scroll |
| `/genres/:id` | Home genre detail | Deezer genre metadata, top tracks with preview playback and hearts, and genre artists |
| `/music` | Медиатека | Search button, 12 favorite tracks in two columns, artists/albums/playlists previews with «Смотреть все» links |
| `/music/tracks` | Library tracks list | Paginated favorite tracks in two columns with status icons, remove and play controls |
| `/music/tracks/:deezerId` | Track detail | Cover hero with play/pause and cover-derived palette, track metadata, status trace, analysis results, and lyrics; playback is handled by the global bottom player |
| `/music/artists` | Library artists list | Paginated favorite artists with remove controls |
| `/music/artists/:id` | Library artist detail | Added tracks, Deezer top tracks, and clickable albums; each section limited to 6 with an in-place show-all toggle |
| `/music/albums` | Library albums list | Paginated albums derived from saved tracks |
| `/music/albums/:albumId` | Library album detail | Shows album metadata and its saved tracks from the media library |
| `/music/playlists` | Library playlists list | Paginated saved playlists from PostgreSQL |
| `/music/playlists/:deezerId` | Library playlist detail | Shows a saved playlist and its Deezer track data |
| `/settings` | Application settings (admin only) | Redirects to `/settings/tracks` |
| `/settings/tracks` | Settings → Все треки | Admin catalog of all shared tracks with server-side search, infinite-scroll pagination, global queue stats (Всего / Обработано / Осталось plus breakdown), a bulk-actions toolbar with retry-all-download-errors, status icons, analysis start/retry, playback, permanent deletion, and links to the nested track detail page |
| `/settings/tracks/:deezerId` | Settings → Track detail | Admin version of the track detail page with cover hero, metadata, analysis results, lyrics, album tracks, processing trace, admin analysis/download controls, permanent deletion, and back navigation to `/settings/tracks`; it renders inside the settings content pane with the sidebar still active |

Home routes are children of `/` and Медиатека routes are children of `/music`;
the same catalog list/detail pages are reused with a `source` prop that selects
Deezer or PostgreSQL data. The two settings pages are children of `/settings`.

Unknown routes use Vue Router's default behavior unless routing fallback logic
is added later.

## Frontend implementation

- App entry: `front/src/main.ts`
- App factory: `front/src/app/app.ts`
- Root component: `front/src/app/App.vue`
- Pinia registration: `front/src/app/app.ts`
- Router with `meta.backTo` parent targets for the header back arrow and
  route scroll behavior: `front/src/app/routes/index.ts`
- Route scroll memory, smooth top navigation, and async scroll restoration:
  `front/src/shared/lib/route-scroll.ts`
- Scroll-to-top button: `front/src/shared/ui/scroll-to-top/ScrollToTopButton.vue`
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
- Paginated/infinite scroll helpers:
  `front/src/shared/lib/use-paginated-query.ts`,
  `front/src/shared/lib/use-infinite-scroll.ts`
- Shared request cache, query keys, and cache helpers:
  `front/src/shared/api/query-client.ts`,
  `front/src/shared/api/query-keys.ts`,
  `front/src/shared/api/music-cache.ts`
- Profile page: `front/src/pages/profile/ui/ProfilePage.vue`
- Settings layout, pages, and Data Table: `front/src/pages/settings/ui/SettingsLayout.vue`, `front/src/pages/settings/ui/SettingsFeatureFlagsPage.vue`, `front/src/pages/settings/ui/SettingsAllTracksPage.vue`, `front/src/pages/settings/ui/SettingsTracksBulkBar.vue`, `front/src/pages/settings/model/use-admin-tracks.ts`, `front/src/pages/settings/ui/FeatureFlagsPanel.vue`, `front/src/pages/settings/ui/FeatureFlagRow.vue`
- Vector representation panel and chart: `front/src/pages/home/ui/VectorRepresentationPanel.vue`, `front/src/pages/home/ui/VectorMapChart.vue`, `front/src/pages/home/model/use-vector-map.ts`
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
- With a cleared cache, verify `/` and `/music` show skeleton placeholders
  (vector map, track rows, artist cards, media cards) while loading and render
  cached data immediately on return visits.
- Verify navigating from Home to an artist/album/chart/genre uses child routes
  under `/`, while navigating from Медиатека uses routes under `/music`.
- Verify list pages load additional items while scrolling and show retry on
  errors.
- Verify the header stays fixed, centered, content-width, and blurs content
  scrolling underneath it.
- Verify the accent back-arrow link appears in the header on catalog list and
  detail pages (including track detail) and on `/profile`, is absent on `/`,
  `/music`, and `/settings`, and navigates to the expected parent route from
  `meta.backTo`.
  On track detail pages, verify navigating from one track to another and
  clicking the back arrow returns to the previously opened track, while a
  direct entry without in-app history falls back to `/music`.
  Verify the header width and text links animate smoothly when the arrow
  appears or disappears between main and inner pages. Verify no page renders a
  «← Назад ...» link in its content.
- Verify that page navigation does not require a full reload.
- Navigate between Home and Медиатека (and between settings sections) within
  the cache lifetime and verify cached data renders without repeated requests;
  see [request-caching.md](./request-caching.md).
- Start a track and verify the bottom player persists while navigating
  between pages.
- Verify the zinc gray background and amber accents across pages.
- Verify the header shows only a user icon (no email or logout button) and
  clicking it opens `/profile` with the user card and logout button.
- Verify `/` shows the vector representation map panel as its first content
  block for both `ADMIN` and `USER` accounts.
- Click the «Настройки» header link and verify `/settings` redirects to
  `/settings/tracks`, shows the full-screen container with left navigation
  «Все треки» first and «Фичефлаги» second, and each section loads in the right
  pane. Verify `/settings/tracks` shows global stats, search, bulk-actions
  toolbar with retry-all-download-errors, track actions, infinite scroll, and
  track titles that open `/settings/tracks/:deezerId` with «Все треки» still
  active in the sidebar and the header back arrow returning to `/settings/tracks`.
- Scroll down a long page (for example Home or a media list), open a deeper
  detail page, and verify the new page smooth-scrolls to the top. Return with
  browser back or the header back arrow and verify the previous scroll
  position is restored after the page content loads. Verify switching settings
  sections smooth-scrolls the right content pane to the top and reduced motion
  makes scroll animations instant.
- Scroll down at least one viewport on a long page (and in the settings content
  pane) and verify the muted bottom-right scroll-to-top button appears above
  the player bar, then scrolls smoothly to the top and hides. Verify it is
  absent before scrolling one screen and with reduced motion it jumps instantly.

## Known limitations

- Remembered scroll positions are kept in memory per route path for the current
  session; if a back target's data reloads with fewer items than before (for
  example unloaded infinite-scroll pages), restoration stops at the available
  content height.
- The in-memory request cache is per browser tab and is not persisted across
  full page reloads; non-realtime external data may be served from cache for up
  to the 5-minute `staleTime` (see [request-caching.md](./request-caching.md)).

## Out of scope

- Authentication and protected routes.
- 404 page.
- Browser history UI or custom history entries beyond Vue Router's default
  behavior.
