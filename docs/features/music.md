# Music

## Purpose

Provide Deezer-backed artist, album, playlist, and track discovery plus locally
persisted favorites. Favorite tracks are downloaded and analyzed
asynchronously through the Kafka processing pipeline.

## Current behavior

- `/` (Главная) renders the global search button, the
  «Векторное представление треков» panel as its first content block (available
  to all authenticated users; see [vector-analysis.md](./vector-analysis.md)),
  and the Deezer chart content loaded from `GET /music/home`: «Треки» (12 chart
  tracks), «Артисты» (10), «Альбомы» (10), «Чарты» (10), and «Жанры» (10 Deezer
  genres, excluding the synthetic `All` genre).
- Home and Медиатека sections use generous responsive vertical spacing
  (`mt-14`/`mt-16`) so blocks have clear visual separation and breathing room.
- The Home and Медиатека pages show shadcn-vue `Skeleton` placeholders while
  their initial data is loading: section headings and action pills plus track
  rows, circular artist cards, square media cards, and the vector map block.
  Cached sections render immediately; on Медиатека, favorite tracks and artist
  cards can appear from cache while only still-loading albums or playlists show
  skeletons.
- Every Home section header has a subtle «Смотреть все» pill button with a
  chevron arrow that opens a dedicated list page nested under the Home route
  (`/tracks`, `/artists`, `/albums`, `/charts`, `/genres`). Each list page
  loads more items while scrolling using the paginated
  `GET /music/home/:section` endpoint. Deezer's `/genre` endpoint returns the
  full genre list without pagination, so the backend slices it in memory.
- Home chart tracks show chart position, cover, title, artist, and duration.
  Rows for tracks not added to favorites show a small «Предпросмотр» badge next
  to the title. Added favorite tracks show compact inline status icons (download,
  genre analysis, text analysis, vector representation, done) instead of the badge, update live over the
  `/updates` WebSocket, and play the downloaded `publicUrl` once available (with
  Deezer preview fallback while audio is still processing). Clicking a pending
  or failed genre, text, or vector analysis icon starts/retries that analysis
  when audio is downloaded, and a failed download icon retries the download.
  Hovering the cover
  reveals play/pause control; track titles of downloaded favorites link to the
  local track detail page `/music/tracks/:deezerId`, while other tracks link to
  Deezer.
  Chart artists open `/artists/:id`, albums open `/albums/:id`, charts open
  `/charts/:id`, and genre cards open `/genres/:id`.
- Home and Медиатека artist detail pages (`/artists/:id` and
  `/music/artists/:id`) share the same layout: first up to 6 tracks added to
  the current user's media library for that artist (matched against the
  primary artist and every contributor; the section is hidden when the user has
  no added tracks for the artist), then the Deezer top-tracks list with
  preview playback, favorite hearts, and inline processing statuses, and
  finally a grid of Deezer artist albums that open the album detail page
  `/albums/:id`. Each of the three sections is capped at 6 items and shows a
  «Смотреть все» button when more items exist; clicking it expands the full
  section in place and switches the button to «Свернуть». Other Home detail
  pages render Deezer data: Deezer albums, Deezer chart playlists, and Deezer
  genres. A genre detail page
  shows the genre header, up to 50 top tracks from Deezer's genre chart, and up
  to 10 genre artists. Deezer tracks include 30-second `preview` playback in the
  global bottom player and favorite hearts; downloaded favorite tracks link to
  the local track detail page while other tracks link to Deezer.
  Chart playlist details can be saved to or removed from Медиатека with the
  heart action.
- Adding a track favorite from Home or any Deezer track list saves the track
  through `POST /music/favorites/tracks` and starts the normal background
  download/analysis pipeline; removing calls
  `DELETE /music/favorites/tracks/:deezerId`, which only removes that user's
  favorite link (the shared track, its audio, and analysis results stay in the
  database). After adding, the mutation patches the cached favorites
  immediately so the row shows processing statuses and loses the
  «Предпросмотр» badge; realtime updates refresh statuses and make the
  downloaded `publicUrl` available for full playback, while the Deezer preview
  remains playable as a fallback during processing. Already-favorited tracks
  use their downloaded `publicUrl` when played, otherwise the Deezer preview is
  used.
- `/music` (Медиатека) contains a right-aligned search button (the processing
  stats pill moved to the admin «Все треки» settings section), followed by:
  - «Избранное»: up to 12 favorite tracks shown in a two-column grid with a
    «Смотреть все» link to `/music/tracks`.
  - «Артисты»: up to 10 saved favorite artists with a link to
    `/music/artists`.
  - «Альбомы»: up to 10 albums derived from saved tracks with a link to
    `/music/albums`.
  - «Плейлисты»: up to 10 saved playlists from PostgreSQL with a link to
    `/music/playlists`.
- Медиатека list pages (`/music/tracks`, `/music/artists`, `/music/albums`,
  `/music/playlists`) use the same catalog page components as Home with the
  library route context and load more rows while scrolling through the
  paginated library endpoints.
- Медиатека detail pages use the same detail page components as Home, but with
  local PostgreSQL data where applicable: `/music/artists/:id` shows the shared
  artist detail sections (saved tracks, Deezer top tracks, and Deezer albums),
  `/music/albums/:albumId` shows saved tracks grouped by album, and
  `/music/playlists/:deezerId` shows the saved playlist with Deezer track
  details. `/music/tracks/:deezerId` is the local track detail page.
- Route nesting reflects the navigation origin: Home shares `/` as its parent
  route (`/artists/:id`, `/albums/:id`, `/charts/:id`, `/genres/:id`,
  `/tracks`), while
  Медиатека shares `/music` as its parent route (`/music/artists/:id`,
  `/music/albums/:albumId`, `/music/playlists/:deezerId`, `/music/tracks`).
- The Медиатека search button opens a local media-library search overlay; the
  same button opens global Deezer search on `/`.
- Search requests are proxied through the backend to Deezer.
- Shared music search is implemented in `front/src/features/music-search` as a
  custom full-page overlay rather than a shadcn-vue Dialog; the overlay blurs
  the underlying page while the search body has no modal/card background.
- The closed search control is a compact button with a search icon and label,
  not an input.
- The open overlay shows a title above the input: `Глобальный поиск` on Home or
  `Поиск по медиатеке` in Медиатека. The title and input stay sticky while
  scrolling.
- `scope="deezer"` (Home) searches only Deezer through `GET /music/search?q=`
  and shows Deezer artists and tracks.
- `scope="library"` (Медиатека) searches only local favorite artists and tracks
  from `GET /music/favorites`; with an empty query it lists the whole media
  library.
- Artist-mode search for a single artist was removed; artist detail pages show
  the current user's added tracks, Deezer top tracks, and Deezer albums.
- Results render artists first as a grid of large round avatars with names
  below, then tracks below in a single-column list.
- Search artist and track results include heart controls for adding/removing
  favorites.
- Opening search focuses its input. Favorite changes patch the shared cached
  favorites query (and still emit `favoritesChanged`); the Медиатека page
  updates from the same cache without a manual reload.
- Search results show available cover or artist images and primary metadata.
- Users can add/remove artists and tracks from favorites.
- Favorites are loaded from PostgreSQL through the shared Vue Query cache;
  navigation within `staleTime` reuses cached data, mutations patch it, and
  realtime updates keep it current (see
  [request-caching.md](./request-caching.md)).
- Admin settings `/settings` is a nested admin-only section in a full-screen
  container with left navigation «Все треки» (`/settings/tracks`) first and
  «Фичефлаги» (`/settings/feature-flags`) second; `/settings` redirects to
  `/settings/tracks`. The «Все треки» section manages all shared tracks
  regardless of library links:
  - a server-side search input filters by title, artist, album, or Deezer ID
    (300 ms debounce) and resets infinite-scroll pagination;
  - the global queue stats block from the Медиатека page (`Всего / Обработано /
    Осталось`, plus optional queued/downloading/analyzing/failed/stopped
    breakdown) is loaded with the track list from the database across all
    shared tracks, not only the currently loaded page. `Обработано` counts
    tracks whose main `status` is `COMPLETED` and which have no active
    text/vector analysis; tracks with main `status = COMPLETED` but a
    `QUEUED`/`RUNNING` text or vector analysis are counted in `Осталось`
    instead. In the local seeded database this shows `132 / 132 / 0` while 130
    tracks have a completed vector embedding, 1 has failed vector analysis, and
    1 has not started it (terminal failed/stopped/not-started analyses do not
    affect the main completed/remaining split);
  - tracks load 20 per page with infinite scroll and show the same two-column
    track rows with cover, title, artist/album, full status icons, play/pause,
    analysis start/retry, download retry, and action menu with permanent
    «Удалить из базы» (no per-user «Удалить» item);
  - above the songs table is a reusable bulk-actions toolbar. Its first action
    is «Повтор скачивания»: it asks the backend to re-enqueue every shared track
    currently in `FAILED` status with a non-null `downloadError`, shows a
    spinner while the request is running, surfaces errors inline, and reloads
    the list/stats when at least one track was retried;
  - track titles link to the nested admin track detail page
    `/settings/tracks/:deezerId`; errors are shown inline with retry;
  - the nested admin track detail page reuses the media-library track detail
    experience inside the settings content pane (cover-derived hero, metadata,
    analysis results, lyrics, album tracks, and processing trace) but loads the
    shared track from `GET /music/admin/tracks/:deezerId`, sends status-trace
    retry and analysis actions to the admin endpoints, hides the per-user
    «Удалить» action, keeps the admin-only «Удалить из базы» action, links album
    tracks under `/settings/tracks`, and returns to `/settings/tracks` after
    deletion or via the header back arrow.
- Media library track rows show cover, title, artist/album, compact inline
  status icons (download, genre analysis, text analysis, vector representation,
  done), and a compact
  shadcn-vue dropdown menu with a round icon trigger, a «Удалить» action, and
  for `ADMIN` users an additional «Удалить из базы» action with a confirmation
  prompt that permanently deletes the shared track from the database together
  with its S3 audio and text-analysis result.
  Genre, text, and vector analysis icons are clickable when audio is already
  downloaded and that analysis is pending or failed: clicking starts/retries
  the analysis through the start endpoint, shows a spinner while the request is
  in flight, and surfaces errors inline above the list; a failed download icon
  retries the download through `POST /music/favorites/tracks/:deezerId/retry`.
  Hovering a cover shows a
  play/pause button that starts/pauses the track in the global player, the
  currently playing row is highlighted with an amber tint and border, and
  clicking a title opens the track detail page `/music/tracks/:deezerId` (see
  [player.md](./player.md)).
- Media library artists use the same avatar-grid cards as search results, with
  a heart button to remove from favorites.
- Artist detail route `/music/artists/:id` (and Home's `/artists/:id`) shows
  the artist in three sections limited to 6 items each with an in-place
  «Смотреть все» / «Свернуть» toggle: added media-library tracks, Deezer top
  tracks, and Deezer albums. Added-track titles link to the track detail page;
  covers have the same hover play/pause button as the media library, and album
  cards open `/albums/:id`.
- The track detail page `/music/tracks/:deezerId` shows a cover hero with the
  track cover, explicit marker, duration, title, artist avatars/names,
  play/pause button, and Deezer link. The hero does not show a processing status
  badge. Playback is handled by
  the global bottom player (see [player.md](./player.md)) using the direct
  public S3 URL returned as `publicUrl`; the page does not embed a separate
  `<audio>` player. The play button is disabled with an explanation until
  `publicUrl` is available and shows a loading state while audio starts. The
  hero's top-right corner has the same round actions dropdown with a «Удалить»
  item (removes the track from the current user's favorites and navigates back
  to `/music`) and, for `ADMIN` users, «Удалить из базы» (permanently deletes
  the shared track row with its S3 audio and text result, then navigates back
  to `/music`), while errors are shown on the page.
- Colors are extracted from the track cover with Color Thief (`colorthief`) and
  applied as CSS custom properties to the page ambient glow, hero gradient and
  border, and play button. While the cover is loading and before its palette is
  resolved, and when a cover is missing or cannot be read, the page keeps a
  neutral zinc theme so no bright accent color flashes.
- Genre result badges appear in the hero block directly under the track title.
  The top three use the cover-derived accent color with contrast text chosen by
  `contrast-color()` (falling back to the palette contrast color), and the
  remaining badges are zinc; they are not repeated in the processing block.
- Below the hero, the track detail page shows a lyrics card above the
  processing card when text analysis is available; the lyrics card has no
  heading and has animated gradient/orb backgrounds using the cover-derived
  palette colors. The lyrics card keeps the same height whether the track is
  playing or paused so the page does not jump between states. While the track
  is not playing, lyrics are shown as a readable compact list with a
  subtle highlight on the current line. While the track is playing, the lyrics
  switch to a centered immersive view: every line keeps the same base font size
  and layout width, so wrapping does not change when the active line changes;
  visual size is changed only with CSS `transform: scale()`. The active line is
  scaled up strongly, nearby lines shrink progressively, all other lines become
  smaller, more transparent and more blurred with distance; line changes are
  animated with a simple opacity fade only, and vertical gaps are increased so
  scaled wrapped lines do not overlap. The active line is auto-scrolled to the
  vertical center of the card. To keep line changes smooth, the active index is
  resolved from playback time in a small page-level wrapper
  (`TrackLyricsPanel.vue`) so time updates that stay on the same line do not
  re-render the page or the lyrics; each line is a separate presentational
  component (`TrackLyricLine.vue`) whose rendered style depends on a distance
  capped at the furthest visible tier, so only the active window of lines
  around the old and new active line is updated instead of the whole list.
  In the playing immersive view the list is also virtualized around the active
  line: only the active line and 8 neighboring lines on each side are rendered
  in the DOM, while hidden lines are represented by height spacers so the
  scrollbar and smooth active-line centering keep working; the paused compact
  view renders the full list. Lyrics use the shared `ScrollArea` component: native scrollbars are
  hidden and a subtle translucent custom scrollbar thumb appears while
  scrolling, so the scrollbar looks the same on macOS, Windows, and in
  different browsers. A button in the top-right corner expands the same lyrics card to
  cover the entire viewport with an animated clip-path expansion (no modal):
  the card becomes larger, its lyrics are centered, typography scales up, and
  the background keeps the cover palette; the button or `Escape` collapses it
  back, and body scrolling is locked while expanded. Under the lyrics the page
  shows a single-column list titled «Другие треки из альбома <название>» (without
  a card frame or padding) containing all tracks of the current track's album
  (including the currently open track) loaded from Deezer by `albumDeezerId`,
  including tracks that are not in the media library yet; each row has a heart
  to add/remove the track from
  favorites (adding starts the normal download/analysis pipeline). Tracks not
  added to favorites show a small «Предпросмотр» badge; added tracks show inline
  status icons (download, genre analysis, text analysis, vector representation,
  done) with the same
  start/retry download and analysis controls as the media library placed before
  the right-aligned duration column so durations stay aligned in one column, no
  longer show the badge, update live over WebSocket, and play their full
  downloaded audio once `publicUrl` is available with the preview fallback
  before that. Downloaded favorite tracks link their title to the local track
  detail page `/music/tracks/:deezerId` instead of Deezer. Non-added tracks can
  still be previewed in the global player. The right column shows
  the information panel followed by the processing card: the information panel
  lists available track metadata (duration, artist, album, Deezer rank,
  added/downloaded dates, genre, text, and vector analysis completion dates
  and durations shown on separate lines within one row each, and Deezer ID),
  and the processing card below it shows the processing trace with per-track
  controls. Rows without data are hidden.
- While the track detail page is loading, the hero block shows a neutral
  shadcn-vue `Skeleton` placeholder matching the hero layout (cover, metadata,
  title, genre badges, artist, action buttons), the left column shows a
  skeleton for the lyrics card and the album tracks section, and the right
  column shows skeletons for the information panel and the processing card.
  The «Другие треки из альбома» loading state renders a separate skeleton for
  the section heading and a separate skeleton for the track rows (position,
  cover, title/subtitle, statuses, duration, and favorite button) instead of a
  «Загрузка…» label; the same `ChartTrackList` skeleton is reused wherever that
  shared list is in a loading state. The lyrics card renders skeleton lines
  while the lyrics request is loading instead of «Загрузка текста…».
- Saved tracks store the primary Deezer artist ID and are linked to a favorite
  artist in PostgreSQL when that artist exists. The track payload is enriched
  with Deezer's `contributors` list from `/track/:deezerId`, stored in track
  metadata, and exposed on public tracks as an `artists` array (with the
  primary artist as a fallback). List rows, the track detail hero, the
  information panel, library search, and the player display all contributing
  artists. In the track detail hero every contributor is rendered in the same
  avatar-and-name style and size and links to their artist page
  (`/music/artists/:deezerId` when a Deezer ID is available); if the source
  provides only a single combined artist string, it is shown as one value.
  Tracks with multiple artists appear in each contributor's artist
  detail added-tracks section. Legacy tracks without stored contributors are
  backfilled from Deezer in the background on startup and on demand when an
  artist detail page is opened.
- Adding a track favorite saves the favorite immediately and responds without
  waiting for audio.
- In the background, the track is queued for download through Kafka, then
  uploaded to S3 under `tracks/<deezerId>/<filename>`. Genre, text, and vector
  analyses are then enqueued according to the feature flags on the settings
  page; vector representation analysis is queued automatically after genre
  analysis completes when its own flag is enabled (see
  [vector-analysis.md](./vector-analysis.md)).
- A single global `/updates` WebSocket subscription (registered while
  authenticated) patches the shared query cache so media library and detail
  pages show download progress, analysis progress/stage, genre results,
  processed/remaining counts, and a round icon retry button on the failed
  download stage (clickable in compact rows as well).
- Each track stage card has per-track round icon play, pause, stop (remove
  process), and retry buttons for its genre, text, and vector analyses, with
  stopped states shown in the trace. Unstarted analyses show only the play
  button; analysis controls are hidden until audio is downloaded. Analysis
  progress bars are not shown for analysis stages; progress appears in the
  stage title.
- Automatic starting of genre, text, and vector analyses is controlled by
  feature flags on the `/settings/feature-flags` page (see
  [feature-flags.md](./feature-flags.md)). Disabling automatic start does not
  prevent starting that analysis manually for a specific track. The vector map
  chart lives on Home and is available to all users (see
  [vector-analysis.md](./vector-analysis.md)).
- Removing a track from the current user's favorites
  (`DELETE /music/favorites/tracks/:deezerId`) removes only that user's
  `UserTrack` link; the shared `Track` row, S3 audio, analysis results, and
  other users' library links remain untouched. An `ADMIN` can permanently
  delete the shared track and its stored audio/text result through
  `DELETE /music/tracks/:deezerId`, exposed as «Удалить из базы» in the track
  row and track detail action menus.
- Tracks are shared across users in the `Track` table (existing physical
  `FavoriteTrack` table): metadata, downloaded audio, and analysis results are
  stored once per Deezer track, while each user has their own `UserTrack` list.
  Adding a track already present in the shared catalog only links it to the
  current user's library without re-downloading or re-analyzing it.
- Seeding and deployment do not link existing tracks to any account. Each user
  links tracks to their own library only by adding them.
- Home and catalog list pages show loading, error with retry, empty states,
  and a load-more indicator/error retry at the scroll sentinel. Favorite toggle
  errors are shown inline without hiding content.

## Frontend implementation

- Music pages live in the `pages/music` slice and compose components without
  rendering lists or data states inline:
  - overview and local detail: `front/src/pages/music/ui/Music.vue`,
    `MusicTrack.vue`, `TrackInfoPanel.vue`, `TrackInfoPanelSkeleton.vue`,
    `TrackLyricsPanel.vue`, `MusicLayout.vue`
  - shared catalog list pages: `MediaTracksPage.vue`, `MediaArtistsPage.vue`,
    `MediaAlbumsPage.vue`, `MediaPlaylistsPage.vue`
  - shared catalog detail pages: `MediaArtistPage.vue`, `MediaAlbumPage.vue`,
    `MediaPlaylistPage.vue`
  - Home-only Deezer genre pages: `MediaGenresPage.vue`, `MediaGenrePage.vue`
  - shared page UI helpers: `CatalogListShell.vue`, `MediaDetailHeader.vue`
  - cached page model composables: `use-media-library.ts`,
    `use-home-catalog.ts`, `use-library-catalog.ts`,
    `use-deezer-track-actions.ts`, `use-track-analysis-actions.ts`,
    `use-artist-detail.ts`,
    `use-album-detail.ts`, `use-playlist-detail.ts`, `use-genre-detail.ts`,
    `use-track-detail.ts`, `use-track-status.ts`, `use-track-lyrics.ts`,
    `use-track-album.ts`, `use-cover-palette.ts`
  - slice-specific API helpers/query keys:
    `front/src/pages/music/api/lyrics.ts`
  - shared cached mutations/cache helpers used by these pages:
    `front/src/shared/api/music-mutations.ts`,
    `front/src/shared/api/music-cache.ts`,
    `front/src/shared/api/music-queries.ts`,
    `front/src/shared/api/query-keys.ts`
  - global `/updates` WebSocket subscription in `front/src/app/App.vue`
    through `useMusicCacheRealtime` patches the query cache, so added tracks
    keep realtime statuses and playback URLs across Deezer and library lists
- Home page: `front/src/pages/home/ui/Home.vue`, `HomeLayout.vue`,
  `VectorRepresentationPanel.vue`, `VectorMapChart.vue` with
  `front/src/pages/home/model/use-home.ts` and `use-vector-map.ts`.
- Presentational entity components:
  - track: `front/src/entities/track/ui/TrackList.vue`,
    `ChartTrackList.vue`, `TrackRow.vue` (shared track row used by both lists),
    `TrackActionsMenu.vue`, `TrackQueueStats.vue`,
    `TrackStatus.vue`, `TrackStatusSkeleton.vue`, `TrackStatusIcons.vue`,
    `TrackLyrics.vue`, `TrackLyricsSkeleton.vue`, `TrackLyricLine.vue`,
    `TrackDetailHeader.vue`
  - artist: `front/src/entities/artist/ui/ArtistGrid.vue`,
    `ArtistProfile.vue`
  - global audio player widget: `front/src/widgets/player/` (see
    [player.md](./player.md))
  - track model helpers: `front/src/entities/track/model/track-stages.ts`,
    `track-stats.ts`, `track-format.ts`, `lyrics.ts`
- Shared generic media grid for albums and playlists:
  `front/src/shared/ui/media-grid/`
- Shared shadcn-vue UI primitives live in `front/src/shared/ui/`; track action
  menus use `front/src/shared/ui/dropdown-menu/`, and loading skeletons use
  `front/src/shared/ui/skeleton/`.
- Shared pagination helpers: `front/src/shared/lib/use-paginated-query.ts`,
  `front/src/shared/lib/use-infinite-scroll.ts`
- Track artist display helpers: `front/src/entities/track/model/track-artists.ts`
- Shared music search feature: `front/src/features/music-search/`
  (`ui/MusicSearch.vue`, `model/use-music-search.ts`)
- Shared HTTP client, music API endpoints/DTOs, and realtime composable:
  `front/src/shared/api/client.ts`, `front/src/shared/api/music.ts`,
  `front/src/shared/api/music-realtime.ts`
- Shared query client/defaults and error helper:
  `front/src/shared/api/query-client.ts`,
  `front/src/shared/api/query-error.ts`
- Routes: `front/src/app/routes/index.ts` with nested Home (`/`) and
  Медиатека (`/music`) route trees:
  - Home: `/`, `/tracks`, `/artists`, `/artists/:id`, `/albums`,
    `/albums/:id`, `/charts`, `/charts/:id`, `/genres`, `/genres/:id`
  - Медиатека: `/music`, `/music/tracks`, `/music/tracks/:deezerId`,
    `/music/artists`, `/music/artists/:id`, `/music/albums`,
    `/music/albums/:albumId`, `/music/playlists`,
    `/music/playlists/:deezerId`
- Settings nested layout, feature flag helpers, and all-tracks management:
  `front/src/pages/settings/ui/SettingsLayout.vue`,
  `front/src/pages/settings/ui/SettingsFeatureFlagsPage.vue`,
  `front/src/pages/settings/ui/SettingsAllTracksPage.vue`,
  `front/src/pages/settings/ui/SettingsTracksBulkBar.vue`,
  `front/src/pages/settings/ui/FeatureFlagsPanel.vue`,
  `front/src/pages/settings/ui/FeatureFlagRow.vue`,
  `front/src/pages/settings/model/use-feature-flags.ts`,
  `front/src/pages/settings/model/use-admin-tracks.ts`,
  `front/src/pages/settings/api/feature-flags.ts`
- Shared track detail page and admin-context support:
  `front/src/pages/music/ui/MusicTrack.vue`,
  `front/src/pages/music/model/use-track-detail.ts`,
  `front/src/pages/music/model/use-track-status.ts`
- Header link and profile page: `front/src/widgets/header/ui/Header.vue`,
  `front/src/pages/profile/ui/ProfilePage.vue`
- API base: `VITE_API_URL`, with `http://localhost:3000` as fallback.

## Backend implementation

- Module: `back/src/modules/music`
- Home chart response: `GET /music/home` proxies Deezer `/chart?limit=12` and
  `/genre`, returning at most 12 tracks and 10 artists/albums/charts/genres.
  Genre failures degrade to an empty genres list without failing Home.
- Home section pagination: `GET /music/home/:section?index=&limit=` with
  `section` in `tracks | albums | artists | charts | genres`; returns
  `{ items, index, limit, hasMore }`. Genres are sliced in memory from Deezer's
  full `/genre` response.
- Home detail data: `GET /music/deezer/albums/:deezerId`,
  `GET /music/deezer/playlists/:deezerId`,
  `GET /music/deezer/genres/:deezerId` (genre metadata, top tracks from
  `/chart/:id/tracks?limit=50`, and up to 10 artists from `/genre/:id/artists`).
  If Deezer's `/album/:id` payload has a different album ID than requested, the
  album endpoint reloads tracks from `/album/:id/tracks?limit=500` and recovers
  the requested album metadata from the first track, so detail pages and
  «Другие треки из альбома» show the correct album's tracks.
- Library pagination: `GET /music/library/tracks?index=&limit=` (default 12),
  `GET /music/library/artists`, `GET /music/library/albums`,
  `GET /music/library/playlists` (default 10).
- Library details: `GET /music/library/albums/:albumId`,
  `GET /music/library/playlists/:deezerId`.
- Deezer search: `GET /music/search?q=<query>`
- Favorites: `GET /music/favorites`
- Artist detail: `GET /music/artists/:deezerId` (local saved tracks plus
  Deezer artist metadata, top tracks, and up to 50 artist albums; Deezer
  top-tracks/albums failures degrade to empty arrays without failing the page)
- Add/remove artists: `POST /music/favorites/artists`, `DELETE /music/favorites/artists/:deezerId`
- Add/remove playlists: `POST /music/favorites/playlists`, `DELETE /music/favorites/playlists/:deezerId`
- Add/remove tracks: `POST /music/favorites/tracks`, `DELETE /music/favorites/tracks/:deezerId`
  (removes only the current user's favorite link; the shared track and S3
  audio remain)
- Admin permanent track deletion: `DELETE /music/tracks/:deezerId` removes the
  shared `Track` row and deletes its `s3Key` and `textAnalysisS3Key` objects
  from S3
- Admin all-tracks API (all `@Roles('ADMIN')`):
  - `GET /music/admin/tracks?index=&limit=&q=` returns
    `{ items, index, limit, hasMore, queue }` over all shared `Track` rows,
    default limit 20, optional case-insensitive substring search over title,
    artist, album, and Deezer ID; `queue` is the global processing stats block;
  - `GET /music/admin/tracks/:deezerId` returns the public track shape for any
    shared track regardless of user library links, or 404 when unknown;
  - `POST /music/admin/tracks/retry-failed-downloads` finds shared tracks with
    `status = FAILED` and a non-null `downloadError`, re-enqueues each download
    through the processing pipeline with one broadcast when any were queued, and
    returns `{ retried }`;
  - `POST /music/admin/tracks/:deezerId/retry` retries processing for any
    shared track;
  - `POST /music/admin/tracks/:deezerId/analysis/:kind/start|stop|reset` with
    `kind` in `genre | text | vector` controls any shared track regardless of
    user library links and returns the updated public track; unknown kind or
    action returns 400 and an unknown track returns 404.
- Retry track processing: `POST /music/favorites/tracks/:deezerId/retry`
- Per-track analysis controls:
  `POST /music/favorites/tracks/:deezerId/analysis/genre/start|stop|reset`,
  `POST /music/favorites/tracks/:deezerId/analysis/text/start|stop|reset`,
  `POST /music/favorites/tracks/:deezerId/analysis/vector/start|stop|reset`
- Vector map: `GET /music/vector-map` (authenticated, any role; all tracks with
  completed vector analysis, PCA 2D coordinates, nearest neighbors by cosine
  similarity, and explained variance ratios; see
  [vector-analysis.md](./vector-analysis.md))
- Feature flags: `GET /feature-flags`, `POST /feature-flags`,
  `PATCH /feature-flags/:key`, `DELETE /feature-flags/:key`
- Prisma models: `User`, `RefreshToken`, `UserTrack`, `Track` (mapped to the
  legacy `FavoriteTrack` table; processing and analysis fields live here),
  `FavoriteArtist`, `FavoritePlaylist`, `FeatureFlag`
- Track contributor normalization/backfill: `back/src/modules/music/track-contributors.ts`
- Background processing: `TrackProcessingService`, `MusicLibraryService`,
  Kafka topics, and the Python `genre-analysis`, `text-analysis`, and
  `vector-analysis` services (see [track-processing.md](./track-processing.md))

## API contract

Home returns `{ tracks, albums, artists, charts, genres }` from Deezer's chart
and genre endpoints, where `charts` are Deezer chart playlists, `genres` are
Deezer genres without the synthetic `All` entry, and tracks include Deezer's
30-second `preview` URL. Home and library section list endpoints return
`{ items, index, limit, hasMore }`. Search returns `{ artists, tracks }` from
Deezer. Favorites return `{ artists, tracks, playlists, queue }` from
PostgreSQL and scoped to the authenticated user's track list; favorite artists
and playlists remain shared. Favorite records are keyed by unique Deezer IDs;
add operations upsert metadata rather than creating duplicates and link the
track to the current user without duplicate processing. Admin all-tracks
returns `{ items, index, limit, hasMore, queue }` from all shared tracks with
the same public track shape and global queue stats.

Album detail responses return `{ album, tracks }`; playlist detail responses
return `{ playlist, tracks }`; genre detail responses return
`{ genre, tracks, artists }`. Artist detail responses return
`{ artist, tracks, topTracks, albums, queue }`, where `tracks` are the current
user's saved tracks, `topTracks` and `albums` come from Deezer, and failures of
those Deezer collections degrade to empty arrays. Home details carry Deezer
album/playlist metadata and Deezer tracks; library album details carry a
derived album with `trackCount` and saved tracks, and library playlist details
carry a saved `FavoritePlaylist` with Deezer track data.

Tracks store `artistDeezerId` from Deezer's nested `artist.id`. PostgreSQL also
has an optional relation between `FavoriteTrack.artistDeezerId` and
`FavoriteArtist.deezerId`; the relation is populated when the artist is present
in favorites. Track metadata also stores the normalized `contributors` array
fetched from Deezer's `/track/:deezerId` endpoint (Deezer ID, name, and
picture). Public tracks include an `artists` array containing every contributor
with a primary-artist fallback. Artist detail responses match saved tracks
against the primary artist ID and every contributor ID, not only `artist.id`.

Adding a favorite track requires an artist name. The track is created (or
reused from the shared catalog) and linked to the current user, and the request
returns immediately with a `QUEUED` status for new tracks. Download, S3 upload,
and neural analysis run asynchronously through Kafka. Downloader or analysis
failures update the track status to `FAILED` with an error message and do not
remove the favorite record.

Each public track includes `title`, `titleShort`, `link`, `preview`,
`duration`, `rank`, `explicitLyrics`, `artistName`, `artistDeezerId`,
`artistPicture`, `artists`, `albumTitle`, `albumDeezerId`, `albumCover`,
`albumCoverSmall`,
`albumCoverMedium`, `albumCoverBig`, `albumCoverXl`, `status`,
`downloadProgress`, `downloadError`, `analysisProgress`, `analysisStage`,
`analysisError`, `analysisRunId`, `genres`, `processingTimeMs`, `downloadedAt`,
`analyzedAt`, `createdAt`, `updatedAt`, `publicUrl`, `textAnalysisStatus`,
`textAnalysisProgress`, `textAnalysisStage`, `textAnalysisError`,
`textAnalysisS3Key`, `textAnalysisRunId`, `textAnalysisProcessingTimeMs`,
`textAnalyzedAt`, `publicTextAnalysisUrl`, `vectorAnalysisStatus`,
`vectorAnalysisProgress`, `vectorAnalysisStage`, `vectorAnalysisError`,
`vectorAnalysisRunId`, `vectorAnalysisProcessingTimeMs`, and
`vectorAnalyzedAt`. The raw `vectorEmbedding` is never included in public track
responses. `queue` contains counts for `total`, `queued`,
`downloading`, `downloaded`, `analyzing`, `completed`, `failed`, `stopped`,
and `remaining`. `remaining` sums queued/downloading/downloaded/analyzing tracks
plus main-completed tracks that still have a queued or running text or vector
analysis; `completed` excludes those active-analysis tracks.
`DELETE /music/favorites/tracks/:deezerId` unlinks the current user's track
without deleting shared data; `DELETE /music/tracks/:deezerId` is admin-only
and permanently deletes the shared track and its stored audio/text result.
Analysis stop/start behavior and automatic-start settings are documented in
[analysis-controls.md](./analysis-controls.md),
[vector-analysis.md](./vector-analysis.md), and
[feature-flags.md](./feature-flags.md).

WebSocket events are documented in
[track-processing.md](./track-processing.md).

## Validation

- Run frontend `npm run build` and `npm run lint:fsd`.
- Run backend `npm run build` and `npm test`.
- Open `/` and verify the vector map panel is the first block for both roles,
  then «Треки» shows up to 12 tracks and «Артисты», «Альбомы», «Чарты», «Жанры»
  show up to 10 cards each, each with a «Смотреть все» link.
- Open each «Смотреть все» link and verify the nested list route loads more
  items while scrolling and shows retry on errors.
- Click an artist, album, chart, or genre on Home and verify the detail page
  opens under the Home route context with Deezer data, playable previews, and
  hearts. On an artist page, verify the added media-library tracks appear
  first when present (and the section is hidden when none are added), followed
  by Deezer top tracks and clickable artist albums that open `/albums/:id`;
  each visible section shows at most 6 items and has
  «Смотреть все» expanding the full section in place and «Свернуть» collapsing
  it again. Verify `/genres` loads more genres while scrolling and
  `/genres/:id` shows genre tracks and artists.
- On Home playlist detail, save the playlist to Медиатека and verify it appears
  in `GET /music/favorites` and the Медиатека «Плейлисты» block.
- Hover a chart track cover on `/`, start the preview, and verify the global
  player shows «предпросмотр» and plays it; click the heart and verify the track
  appears in Медиатека and starts processing.
- Search for an artist and track on `/` and verify Deezer result sections.
- Use the search button on `/music` and verify only media-library favorites
  appear.
- Verify the stats pill is no longer on Медиатека (search button remains),
  «Избранное» shows up to 12 tracks in two columns with «Смотреть все», and the
  artists/albums/playlists blocks show PostgreSQL data with their links.
- With a cleared cache, load Home and Медиатека and verify skeleton placeholders
  appear for the vector map, section headings, track rows, artist cards, and
  media cards instead of «Загрузка…» labels; revisit cached pages and verify
  loaded content renders without skeleton flash. Open an artist detail page on
  a cleared cache and verify the header avatar/name and the three sections
  (added tracks, Deezer tracks, albums) show skeletons while loading.
- On Медиатека, verify cached favorite tracks and artists render immediately
  when only albums or playlists are still loading.
- Open `/settings` as admin and verify it redirects to `/settings/tracks` and
  the sidebar lists «Все треки» before «Фичефлаги». On `/settings/tracks` verify
  the global stats block (`Всего / Обработано / Осталось`), debounced search by
  title/artist/album/Deezer ID, the bulk-actions toolbar with
  retry-all-download-errors (including spinner, retried/empty notice, error
  handling, and list/stats reload), infinite scroll of 20-track pages, analysis
  start/retry icons, permanent delete with confirmation and queue-stats
  refresh, and the absence of the per-user «Удалить» action. Verify track
  titles open `/settings/tracks/:deezerId` inside the settings pane with
  «Все треки» still active, the detail page loads shared tracks absent from the
  admin's favorites, status actions use admin endpoints, the album list links
  stay under `/settings/tracks`, «Удалить» is hidden, «Удалить из базы» works
  and returns to `/settings/tracks`, and the header back arrow returns to
  `/settings/tracks`. Verify regular users cannot open `/settings/tracks` or
  `/settings/tracks/:deezerId` and get 403 from `/music/admin/*`.
- Open `/music/tracks`, `/music/artists`, `/music/albums`, and
  `/music/playlists` and verify paginated loading while scrolling. Open
  `/music/artists/:id` and verify it shows the same three sections (added
  tracks, Deezer top tracks, and clickable Deezer albums), each limited to 6
  items with its own «Смотреть все» / «Свернуть» toggle, as the Home artist
  page.
- Add and remove favorites, reopen the page, and verify PostgreSQL-backed local
  results.
- Add a favorite track from a Deezer chart, album, artist, genre, or playlist
  list and verify its row shows status icons instead of the «Предпросмотр» badge,
  the statuses update over the WebSocket, and playback switches to the
  downloaded `publicUrl` when ready while preview playback works in the meantime.
- Save a track that Deezer lists with multiple contributors (for example a
  collaboration with a featured artist), open each contributing artist's detail
  page, and verify the track appears in the added-tracks section for every
  contributor; verify the track detail hero shows every artist with the same
  avatar-and-name style and clicking each artist opens their page, and the list
  rows, information panel, library search, and player show all contributing
  artist names.
- Open a track from the media library and verify the cover hero (without a
  processing status badge), cover-derived palette, play/pause button, lyrics,
  album tracks card, available metadata, and processing trace appear on
  `/music/tracks/:deezerId`; genre, text, and vector analysis rows show the
  completion date and duration on separate lines, and the processing card sits below the
  information panel in the right column. Verify «Другие треки из альбома» lists
  all Deezer album tracks (including the open track) in one column without a
  card frame, even when they are not in the library; while loading, verify the
  hero, lyrics card, album heading and track rows show skeleton placeholders
  (not «Загрузка…» / «Загрузка текста…»), and the information and processing
  panels also show skeletons during the initial page load and lyrics fetch;
  previews play, and clicking a heart adds the
  track, starts its download, hides its «Предпросмотр» badge, and shows inline
  status icons that update over the WebSocket. Verify tracks not added to
  favorites in Deezer chart and album lists show the small «Предпросмотр» badge,
  while added favorites show status icons and no badge, and become fully
  playable once their `publicUrl` is available. Verify lyrics switch to the spaced centered
  immersive view while playing with a constant base font size per line and
  `transform: scale()` visual sizing (no reflow when the active line changes),
  the playing view renders only the virtualized active-line window while the
  paused view renders the full list, and the lyrics card has the same height in
  playing and paused states, expand/collapse
  fullscreen from the top-right button (`Escape` also collapses), and tracks
  without `publicUrl` show a disabled play button with an explanation, and
  tracks with audio start/pause in the global bottom player from the hero
  button.
- Hover a favorite track cover on `/music` or an artist page, start playback,
  and verify the global bottom player persists across routes and only one track
  plays at a time.
- Navigate between Home, Медиатека, media list/detail pages, and admin
  settings within `staleTime`; verify cached data renders immediately without
  repeated `/api/music/*` requests, while mutations and WebSocket updates patch
  the shared cache.
- Add/remove a favorite and verify the UI updates immediately from the mutation
  response and derived counts/lists refresh; deny or fail a request and verify
  the existing inline error and retry behavior remains.
- Add a track favorite and verify progress updates over the WebSocket, the MP3
  appears in S3, `FavoriteTrack.s3Key` is populated, and analysis results are
  stored on the track row.
- On `/music` and `/music/tracks`, click a failed download status icon and
  verify `POST /music/favorites/tracks/:deezerId/retry` is sent and the row
  shows a spinner; click pending/failed genre, text, and vector status icons and
  verify the corresponding analysis starts or retries.
- Remove a favorite track and verify it disappears from the current user's
  library while `GET /music/favorites` and the database still contain the
  shared track for another user. As an admin, use «Удалить из базы» in the row
  or track detail menu, confirm, and verify the shared track and its S3 audio
  are deleted; as a regular user the item is absent.

## Known limitations

- Favorite tracks are per-user; favorite artists and playlists remain global in the current application.
- Authentication uses plaintext passwords temporarily (see [auth.md](./auth.md)).
- Home preview playback is limited to Deezer's 30-second preview until the
  track is added to favorites and its full audio is downloaded.
- Library albums are derived from saved tracks rather than stored as separate
  favorite album records.
- The track detail album-tracks card requires a stored Deezer album id in the
  favorite track metadata; tracks without one do not show the card.
- Deletions are best-effort and return success if no matching record exists.
  Removing a favorite only unlinks the user; admin permanent deletion ignores
  S3 cleanup failures and still removes the DB row, and affects all users who
  had the shared track.
- Track download, S3 upload, and analysis run asynchronously after the favorite
  is created.
- Cover palette extraction depends on the cover image being readable from the
  page origin; if CORS or loading fails, the track detail page falls back to the
  neutral zinc theme.
- Failed downloads/analysis require manual retry; there is no automatic retry
  policy.
- Track contributor enrichment depends on Deezer's `/track/:deezerId` response;
  when Deezer is unavailable, legacy tracks without stored contributors match
  only their primary artist until a later backfill succeeds.
- Automatic-start flags only apply to future download/recovery transitions and do
  not retroactively enqueue existing stopped tracks.
