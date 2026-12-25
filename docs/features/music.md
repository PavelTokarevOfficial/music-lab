# Music

## Purpose

Provide Deezer-backed artist, album, playlist, and track discovery plus locally
persisted favorites. Favorite tracks are downloaded and analyzed
asynchronously through the Kafka processing pipeline.

## Current behavior

- `/` (Главная) renders the global search button and the Deezer chart content
  loaded from `GET /music/home`: «Треки» (12 chart tracks), «Артисты» (10),
  «Альбомы» (10), «Чарты» (10), and «Жанры» (10 Deezer genres, excluding the
  synthetic `All` genre).
- Home and Медиатека sections use generous responsive vertical spacing
  (`mt-14`/`mt-16`) so blocks have clear visual separation and breathing room.
- Every Home section header has a subtle «Смотреть все» pill button with a
  chevron arrow that opens a dedicated list page nested under the Home route
  (`/tracks`, `/artists`, `/albums`, `/charts`, `/genres`). Each list page
  loads more items while scrolling using the paginated
  `GET /music/home/:section` endpoint. Deezer's `/genre` endpoint returns the
  full genre list without pagination, so the backend slices it in memory.
- Home chart tracks show chart position, cover, title, artist, and duration.
  Hovering the cover reveals play/pause control; track titles link to Deezer.
  Chart artists open `/artists/:id`, albums open `/albums/:id`, charts open
  `/charts/:id`, and genre cards open `/genres/:id`.
- Home detail pages render Deezer data: artist top tracks, Deezer albums,
  Deezer chart playlists, and Deezer genres. A genre detail page shows the
  genre header, up to 50 top tracks from Deezer's genre chart, and up to 10
  genre artists. Deezer tracks include 30-second `preview` playback in the
  global bottom player, favorite hearts, and no local track detail link.
  Chart playlist details can be saved to or removed from Медиатека with the
  heart action.
- Adding a track favorite from Home saves the Deezer track through
  `POST /music/favorites/tracks` and starts the normal background
  download/analysis pipeline; removing calls
  `DELETE /music/favorites/tracks/:deezerId`. Already-favorited tracks use
  their downloaded `publicUrl` when played, otherwise the Deezer preview is
  used.
- `/music` (Медиатека) contains a stats pill (with rounded-full corners) and
  search button in one row, followed by:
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
  local PostgreSQL data: `/music/artists/:id` shows saved tracks,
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
- Artist-mode search for a single artist was removed; artist detail pages only
  display saved tracks.
- Results render artists first as a grid of large round avatars with names
  below, then tracks below in a single-column list.
- Search artist and track results include heart controls for adding/removing
  favorites.
- Opening search focuses its input. Favorite changes emit `favoritesChanged`;
  the Медиатека page reloads its favorites data in response.
- Search results show available cover or artist images and primary metadata.
- Users can add/remove artists and tracks from favorites.
- Favorites are loaded from PostgreSQL when the page opens.
- Media library track rows show cover, title, artist/album, compact inline
  status icons (download, genre analysis, text analysis, done), and a compact
  shadcn-vue dropdown menu with a round icon trigger and a «Удалить» action.
  Genre and text analysis icons are clickable when audio is already downloaded
  and that analysis is pending or failed: clicking starts/retries the analysis
  through the start endpoint, shows a spinner while the request is in flight,
  and surfaces errors inline above the list;
  hovering a cover shows a
  play/pause button that starts/pauses the track in the global player, the
  currently playing row is highlighted with an amber tint and border, and
  clicking a title opens the track detail page `/music/tracks/:deezerId` (see
  [player.md](./player.md)).
- Media library artists use the same avatar-grid cards as search results, with
  a heart button to remove from favorites.
- Artist detail route `/music/artists/:id` shows the artist and saved tracks
  from the media library; track titles link to the track detail page, and
  covers have the same hover play/pause button as the media library.
- The track detail page `/music/tracks/:deezerId` shows a cover hero with the
  track cover, status badge, explicit marker, duration, title, artist
  avatar/name, album, play/pause button, and Deezer link. Playback is handled by
  the global bottom player (see [player.md](./player.md)) using the direct
  public S3 URL returned as `publicUrl`; the page does not embed a separate
  `<audio>` player. The play button is disabled with an explanation until
  `publicUrl` is available and shows a loading state while audio starts. The
  hero's top-right corner has the same round actions dropdown with a «Удалить»
  item; deleting removes the track from favorites and navigates back to
  `/music`, while errors are shown on the page.
- Colors are extracted from the track cover with Color Thief (`colorthief`) and
  applied as CSS custom properties to the page ambient glow, hero gradient and
  border, and play button. When a cover is missing or cannot be read, the page
  keeps its neutral amber theme.
- Genre result badges appear in the hero block directly under the track title.
  The top three use the cover-derived accent color with contrast text chosen by
  `contrast-color()` (falling back to the palette contrast color), and the
  remaining badges are zinc; they are not repeated in the processing block.
- Below the hero, the track detail page shows a lyrics card above the
  processing card when text analysis is available; the lyrics card has no
  heading. When this track is loaded in the global player, the lyric line
  matching `currentTime` is highlighted and auto-scrolled to the vertical
  center of the card. The processing card shows the processing trace with
  per-track controls, and an information panel in the right column lists
  available track metadata (duration, artist, album, Deezer rank,
  added/downloaded dates, genre and text analysis completion date with their
  durations combined on one row each, and Deezer ID). Rows without data are
  hidden.
- Saved tracks store the Deezer artist ID and are linked to a favorite artist
  in PostgreSQL when that artist exists.
- Adding a track favorite saves the favorite immediately and responds without
  waiting for audio.
- In the background, the track is queued for download through Kafka, then
  uploaded to S3 under `tracks/<deezerId>/<filename>`. Genre and text analyses
  are then enqueued independently according to the feature flags on the
  settings page.
- Media library and detail pages subscribe to the `/updates` WebSocket
  namespace and show download progress, analysis progress/stage, genre results,
  processed/remaining counts, and a round icon retry button on the failed
  download stage.
- Each track stage card has per-track round icon play, pause, stop (remove
  process), and retry buttons for its genre and text analyses, with stopped
  states shown in the trace. Unstarted analyses show only the play button;
  analysis controls are hidden until audio is downloaded. Analysis progress bars
  are not shown for analysis stages; progress appears in the stage title.
- Automatic starting of genre and text analyses after adding a track is
  controlled by feature flags on the `/settings` page (see
  [feature-flags.md](./feature-flags.md)). Disabling automatic start does not
  prevent starting that analysis manually for a specific track.
- Removing a track favorite attempts to remove its S3 object and its
  PostgreSQL record.
- Home and catalog list pages show loading, error with retry, empty states,
  and a load-more indicator/error retry at the scroll sentinel. Favorite toggle
  errors are shown inline without hiding content.

## Frontend implementation

- Music pages live in the `pages/music` slice and compose components without
  rendering lists or data states inline:
  - overview and local detail: `front/src/pages/music/ui/Music.vue`,
    `MusicTrack.vue`, `TrackInfoPanel.vue`, `MusicLayout.vue`
  - shared catalog list pages: `MediaTracksPage.vue`, `MediaArtistsPage.vue`,
    `MediaAlbumsPage.vue`, `MediaPlaylistsPage.vue`
  - shared catalog detail pages: `MediaArtistPage.vue`, `MediaAlbumPage.vue`,
    `MediaPlaylistPage.vue`
  - Home-only Deezer genre pages: `MediaGenresPage.vue`, `MediaGenrePage.vue`
  - shared page UI helpers: `CatalogListShell.vue`, `MediaDetailHeader.vue`
  - page model composables: `use-media-library.ts`,
    `use-home-catalog.ts`, `use-library-catalog.ts`,
    `use-deezer-track-actions.ts`, `use-artist-detail.ts`,
    `use-album-detail.ts`, `use-playlist-detail.ts`, `use-genre-detail.ts`,
    `use-track-detail.ts`, `use-track-status.ts`, `use-track-lyrics.ts`,
    `use-cover-palette.ts`
  - slice-specific API helpers: `front/src/pages/music/api/track-actions.ts`,
    `front/src/pages/music/api/lyrics.ts`
- Home page: `front/src/pages/home/ui/Home.vue`, `HomeLayout.vue` with
  `front/src/pages/home/model/use-home.ts`.
- Presentational entity components:
  - track: `front/src/entities/track/ui/TrackList.vue`,
    `ChartTrackList.vue`, `TrackActionsMenu.vue`, `TrackQueueStats.vue`,
    `TrackStatus.vue`, `TrackStatusIcons.vue`, `TrackLyrics.vue`,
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
  menus use `front/src/shared/ui/dropdown-menu/`.
- Shared pagination helpers: `front/src/shared/lib/use-paginated-list.ts`,
  `front/src/shared/lib/use-infinite-scroll.ts`
- Shared music search feature: `front/src/features/music-search/`
  (`ui/MusicSearch.vue`, `model/use-music-search.ts`)
- Shared HTTP client, music API endpoints/DTOs, and realtime composable:
  `front/src/shared/api/client.ts`, `front/src/shared/api/music.ts`,
  `front/src/shared/api/music-realtime.ts`
- Routes: `front/src/app/routes/index.ts` with nested Home (`/`) and
  Медиатека (`/music`) route trees:
  - Home: `/`, `/tracks`, `/artists`, `/artists/:id`, `/albums`,
    `/albums/:id`, `/charts`, `/charts/:id`, `/genres`, `/genres/:id`
  - Медиатека: `/music`, `/music/tracks`, `/music/tracks/:deezerId`,
    `/music/artists`, `/music/artists/:id`, `/music/albums`,
    `/music/albums/:albumId`, `/music/playlists`,
    `/music/playlists/:deezerId`
- Settings page and feature flag helpers: `front/src/pages/settings/ui/Settings.vue`,
  `front/src/pages/settings/ui/FeatureFlagsPanel.vue`,
  `front/src/pages/settings/ui/FeatureFlagRow.vue`,
  `front/src/pages/settings/model/use-feature-flags.ts`,
  `front/src/pages/settings/api/feature-flags.ts`
- Header link: `front/src/widgets/header/ui/Header.vue`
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
- Library pagination: `GET /music/library/tracks?index=&limit=` (default 12),
  `GET /music/library/artists`, `GET /music/library/albums`,
  `GET /music/library/playlists` (default 10).
- Library details: `GET /music/library/albums/:albumId`,
  `GET /music/library/playlists/:deezerId`.
- Deezer search: `GET /music/search?q=<query>`
- Favorites: `GET /music/favorites`
- Artist detail: `GET /music/artists/:deezerId` (local saved tracks plus
  Deezer artist/top tracks for Home context)
- Add/remove artists: `POST /music/favorites/artists`, `DELETE /music/favorites/artists/:deezerId`
- Add/remove playlists: `POST /music/favorites/playlists`, `DELETE /music/favorites/playlists/:deezerId`
- Add/remove tracks: `POST /music/favorites/tracks`, `DELETE /music/favorites/tracks/:deezerId`
- Retry track processing: `POST /music/favorites/tracks/:deezerId/retry`
- Per-track analysis controls:
  `POST /music/favorites/tracks/:deezerId/analysis/genre/start|stop`,
  `POST /music/favorites/tracks/:deezerId/analysis/text/start|stop`
- Feature flags: `GET /feature-flags`, `POST /feature-flags`,
  `PATCH /feature-flags/:key`, `DELETE /feature-flags/:key`
- Prisma models: `FavoriteArtist`, `FavoriteTrack` (processing and analysis
  fields live on `FavoriteTrack`), `FavoritePlaylist`, `FeatureFlag`
- Background processing: `TrackProcessingService`, `MusicLibraryService`,
  Kafka topics, and the Python genre-analysis service (see
  [track-processing.md](./track-processing.md))

## API contract

Home returns `{ tracks, albums, artists, charts, genres }` from Deezer's chart
and genre endpoints, where `charts` are Deezer chart playlists, `genres` are
Deezer genres without the synthetic `All` entry, and tracks include Deezer's
30-second `preview` URL. Home and library section list endpoints return
`{ items, index, limit, hasMore }`. Search returns `{ artists, tracks }` from
Deezer. Favorites return `{ artists, tracks, playlists, queue }` from
PostgreSQL. Favorite records are keyed by unique Deezer IDs; add operations
upsert metadata rather than creating duplicates.

Album detail responses return `{ album, tracks }`; playlist detail responses
return `{ playlist, tracks }`; genre detail responses return
`{ genre, tracks, artists }`. Home details carry Deezer album/playlist
metadata and Deezer tracks; library album details carry a derived album with
`trackCount` and saved tracks, and library playlist details carry a saved
`FavoritePlaylist` with Deezer track data.

Tracks store `artistDeezerId` from Deezer's nested `artist.id`. PostgreSQL also
has an optional relation between `FavoriteTrack.artistDeezerId` and
`FavoriteArtist.deezerId`; the relation is populated when the artist is present
in favorites. Existing or non-favorite artists are matched in artist detail
responses using the track metadata fallback.

Adding a favorite track requires an artist name. The favorite is created and
the request returns immediately with a `QUEUED` status. Download, S3 upload,
and neural analysis run asynchronously through Kafka. Downloader or analysis
failures update the track status to `FAILED` with an error message and do not
remove the favorite record.

Each public track includes `title`, `titleShort`, `link`, `preview`,
`duration`, `rank`, `explicitLyrics`, `artistName`, `artistDeezerId`,
`artistPicture`, `albumTitle`, `albumCover`, `albumCoverSmall`,
`albumCoverMedium`, `albumCoverBig`, `albumCoverXl`, `status`,
`downloadProgress`, `downloadError`, `analysisProgress`, `analysisStage`,
`analysisError`, `analysisRunId`, `genres`, `processingTimeMs`, `downloadedAt`,
`analyzedAt`, `createdAt`, `updatedAt`, `textAnalysisStatus`,
`textAnalysisProgress`, `textAnalysisStage`, `textAnalysisError`,
`textAnalysisS3Key`, `textAnalysisRunId`, `textAnalysisProcessingTimeMs`,
`textAnalyzedAt`, and `publicTextAnalysisUrl`. `queue` contains counts for `total`, `queued`,
`downloading`, `downloaded`, `analyzing`, `completed`, `failed`, and `stopped`.
Analysis stop/start behavior and automatic-start settings are documented in
[analysis-controls.md](./analysis-controls.md) and
[feature-flags.md](./feature-flags.md).

WebSocket events are documented in
[track-processing.md](./track-processing.md).

## Validation

- Run frontend `npm run build` and `npm run lint:fsd`.
- Run backend `npm run build` and `npm test`.
- Open `/` and verify «Треки» shows up to 12 tracks and «Артисты», «Альбомы»,
  «Чарты», «Жанры» show up to 10 cards each, each with a «Смотреть все» link.
- Open each «Смотреть все» link and verify the nested list route loads more
  items while scrolling and shows retry on errors.
- Click an artist, album, chart, or genre on Home and verify the detail page
  opens under the Home route context with Deezer data, playable previews, and
  hearts. Verify `/genres` loads more genres while scrolling and `/genres/:id`
  shows genre tracks and artists.
- On Home playlist detail, save the playlist to Медиатека and verify it appears
  in `GET /music/favorites` and the Медиатека «Плейлисты» block.
- Hover a chart track cover on `/`, start the preview, and verify the global
  player shows «предпросмотр» and plays it; click the heart and verify the track
  appears in Медиатека and starts processing.
- Search for an artist and track on `/` and verify Deezer result sections.
- Use the search button on `/music` and verify only media-library favorites
  appear.
- Verify the stats pill and search button share the top row of Медиатека,
  «Избранное» shows up to 12 tracks in two columns with «Смотреть все», and the
  artists/albums/playlists blocks show PostgreSQL data with their links.
- Open `/music/tracks`, `/music/artists`, `/music/albums`, and
  `/music/playlists` and verify paginated loading while scrolling.
- Add and remove favorites, reopen the page, and verify PostgreSQL-backed local
  results.
- Open a track from the media library and verify the cover hero, cover-derived
  palette, play/pause button, status, processing trace, results, lyrics, and
  available metadata appear on `/music/tracks/:deezerId`; genre and text
  analysis rows show the completion date and duration together. Verify tracks without
  `publicUrl` show a disabled play button with an explanation, and tracks with
  audio start/pause in the global bottom player from the hero button.
- Hover a favorite track cover on `/music` or an artist page, start playback,
  and verify the global bottom player persists across routes and only one track
  plays at a time.
- Add a track favorite and verify progress updates over the WebSocket, the MP3
  appears in S3, `FavoriteTrack.s3Key` is populated, and analysis results are
  stored on the track row.

## Known limitations

- Favorites are global in the current application; there is no per-user account model.
- Home preview playback is limited to Deezer's 30-second preview until the
  track is added to favorites and its full audio is downloaded.
- Library albums are derived from saved tracks rather than stored as separate
  favorite album records.
- Deletions are best-effort and return success if no matching record exists.
- Track download, S3 upload, and analysis run asynchronously after the favorite
  is created.
- Cover palette extraction depends on the cover image being readable from the
  page origin; if CORS or loading fails, the track detail page falls back to the
  neutral amber theme.
- Failed downloads/analysis require manual retry; there is no automatic retry
  policy.
- Automatic-start flags only apply to future download/recovery transitions and do
  not retroactively enqueue existing stopped tracks.
