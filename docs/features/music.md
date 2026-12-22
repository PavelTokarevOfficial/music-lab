# Music

## Purpose

Provide Deezer-backed artist and track search plus locally persisted favorites.
Favorite tracks are downloaded and analyzed asynchronously through the Kafka
processing pipeline.

## Current behavior

- `/music` (Медиатека) contains a stats pill (with rounded-full corners) and search button in one row, followed by an «Избранное» track list in one column and an artists grid.
- The Медиатека search button opens a local media-library search overlay; the same button opens global Deezer search on `/`.
- `/music/artists/:id` is the artist detail route and `/music/tracks/:deezerId` is the track detail route.
- Old `/music/artists` and `/music/tracks` URLs redirect to `/music`.
- `/` renders the Home page with the global search button (see [application-shell.md](./application-shell.md)).
- Search requests are proxied through the backend to Deezer.
- Shared music search is implemented in `front/src/features/music-search` as a custom full-page overlay rather than a shadcn-vue Dialog; the overlay blurs the underlying page while the search body has no modal/card background.
- The closed search control is a compact button with a search icon and label, not an input.
- The open overlay shows a title above the input: `Глобальный поиск` on Home or `Поиск по медиатеке` in Медиатека. The title and input stay sticky while scrolling.
- `scope="deezer"` (Home) searches only Deezer through `GET /music/search?q=` and shows Deezer artists and tracks.
- `scope="library"` (Медиатека) searches only local favorite artists and tracks from `GET /music/favorites`; with an empty query it lists the whole media library.
- Artist-mode search for a single artist was removed; artist detail pages only display saved tracks.
- Results render artists first as a grid of large round avatars with names below, then tracks below in a single-column list.
- Search artist and track results include heart controls for adding/removing favorites.
- Opening search focuses its input. Favorite changes emit `favoritesChanged`; the Медиатека page reloads its favorites data in response.
- Search results show available cover or artist images and primary metadata.
- Users can add/remove artists and tracks from favorites.
- Favorites are loaded from PostgreSQL when the page opens.
- Media library track rows show cover, title, artist/album, compact inline status icons (download, genre analysis, text analysis, done), and a remove button; hovering a cover shows a play button that starts the track in the global player, and clicking a title opens the track detail page `/music/tracks/:deezerId` (see [player.md](./player.md)).
- Media library artists use the same avatar-grid cards as search results, with a heart button to remove from favorites.
- After the artists section, Медиатека renders «Альбомы» and «Плейлисты» sections with Yandex-Music-like square cover cards; these are static layout placeholders with no backend data yet.
- Artist detail route `/music/artists/:id` shows the artist and saved tracks from the media library; track titles link to the track detail page, and covers have the same hover play button as the media library.
- The track detail page shows the track status trace, analysis results, and lyrics. Audio playback is handled only by the global bottom player (see [player.md](./player.md)), using the direct public S3 URL returned as `publicUrl`; the page no longer embeds a separate `<audio>` player.
- Saved tracks store the Deezer artist ID and are linked to a favorite artist in PostgreSQL when that artist exists.
- Adding a track favorite saves the favorite immediately and responds without waiting for audio.
- In the background, the track is queued for download through Kafka, then uploaded to S3 under `tracks/<deezerId>/<filename>`. Genre and text analyses are then enqueued independently according to the feature flags on the settings page.
- Media library and detail pages subscribe to the `/updates` WebSocket namespace and show download progress, analysis progress/stage, genre results, processed/remaining counts, and a round icon retry button on the failed download stage.
- Each track stage card has per-track round icon play, pause, stop (remove process), and retry buttons for its genre and text analyses, with stopped states shown in the trace. Unstarted analyses show only the play button; analysis controls are hidden until audio is downloaded. Analysis progress bars are not shown for analysis stages; progress appears in the stage title.
- Automatic starting of genre and text analyses after adding a track is controlled by feature flags on the `/settings` page (see [feature-flags.md](./feature-flags.md)). Disabling automatic start does not prevent starting that analysis manually for a specific track.
- Removing a track favorite attempts to remove its S3 object and its PostgreSQL record.

## Frontend implementation

- Music pages live in the `pages/music` slice and compose components without
  rendering lists or data states inline:
  - pages: `front/src/pages/music/ui/Music.vue` (media library),
    `front/src/pages/music/ui/MusicArtist.vue`,
    `front/src/pages/music/ui/MusicTrack.vue`
  - page model composables: `front/src/pages/music/model/use-media-library.ts`,
    `front/src/pages/music/model/use-artist-detail.ts`,
    `front/src/pages/music/model/use-track-detail.ts`,
    `front/src/pages/music/model/use-track-status.ts`,
    `front/src/pages/music/model/use-track-lyrics.ts`
  - slice-specific API helpers: `front/src/pages/music/api/track-actions.ts`,
    `front/src/pages/music/api/lyrics.ts`
- Presentational entity components:
  - track: `front/src/entities/track/ui/TrackList.vue`,
    `TrackQueueStats.vue`, `TrackStatus.vue`, `TrackStatusIcons.vue`,
    `TrackLyrics.vue`, `TrackDetailHeader.vue`
  - global audio player widget: `front/src/widgets/player/` (see
    [player.md](./player.md))
  - track model helpers: `front/src/entities/track/model/track-stages.ts`,
    `track-stats.ts`, `lyrics.ts`
  - artist: `front/src/entities/artist/ui/ArtistGrid.vue`,
    `ArtistProfile.vue`
- Shared generic media grid for albums and playlists:
  `front/src/shared/ui/media-grid/`
- Shared music search feature: `front/src/features/music-search/`
  (`ui/MusicSearch.vue`, `model/use-music-search.ts`)
- Shared HTTP client, music API endpoints/DTOs, and realtime composable:
  `front/src/shared/api/client.ts`, `front/src/shared/api/music.ts`,
  `front/src/shared/api/music-realtime.ts`
- Settings page and feature flag helpers: `front/src/pages/settings/ui/Settings.vue`,
  `front/src/pages/settings/ui/FeatureFlagsPanel.vue`,
  `front/src/pages/settings/ui/FeatureFlagRow.vue`,
  `front/src/pages/settings/model/use-feature-flags.ts`,
  `front/src/pages/settings/api/feature-flags.ts`
- Routes: `/music`, `/music/artists/:deezerId`, `/music/tracks/:deezerId`
- Header link: `front/src/widgets/header/ui/Header.vue`
- API base: `VITE_API_URL`, with `http://localhost:3000` as fallback.

## Backend implementation

- Module: `back/src/modules/music`
- Deezer search: `GET /music/search?q=<query>`
- Favorites: `GET /music/favorites`
- Artist detail: `GET /music/artists/:deezerId`
- Add/remove artists: `POST /music/favorites/artists`, `DELETE /music/favorites/artists/:deezerId`
- Add/remove tracks: `POST /music/favorites/tracks`, `DELETE /music/favorites/tracks/:deezerId`
- Retry track processing: `POST /music/favorites/tracks/:deezerId/retry`
- Per-track analysis controls:
  `POST /music/favorites/tracks/:deezerId/analysis/genre/start|stop`,
  `POST /music/favorites/tracks/:deezerId/analysis/text/start|stop`
- Feature flags: `GET /feature-flags`, `POST /feature-flags`,
  `PATCH /feature-flags/:key`, `DELETE /feature-flags/:key`
- Prisma models: `FavoriteArtist`, `FavoriteTrack` (processing and analysis fields live on `FavoriteTrack`), `FeatureFlag`
- Background processing: `TrackProcessingService`, `MusicLibraryService`, Kafka topics, and the Python genre-analysis service (see [track-processing.md](./track-processing.md))

## API contract

Search returns `{ artists, tracks }` from Deezer. Favorites return
`{ artists, tracks, queue }` from PostgreSQL. Favorite records are keyed by
unique Deezer IDs; add operations upsert metadata rather than creating
duplicates.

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

Each public track includes `status`, `downloadProgress`, `downloadError`,
`analysisProgress`, `analysisStage`, `analysisError`, `analysisRunId`, `genres`,
`processingTimeMs`, `downloadedAt`, `analyzedAt`, `textAnalysisStatus`,
`textAnalysisProgress`, `textAnalysisStage`, `textAnalysisError`,
`textAnalysisS3Key`, `textAnalysisRunId`, `textAnalysisProcessingTimeMs`, and
`publicTextAnalysisUrl`. `queue` contains counts for `total`, `queued`,
`downloading`, `downloaded`, `analyzing`, `completed`, `failed`, and `stopped`.
Analysis stop/start behavior and automatic-start settings are documented in
[analysis-controls.md](./analysis-controls.md) and
[feature-flags.md](./feature-flags.md).

WebSocket events are documented in
[track-processing.md](./track-processing.md).

## Validation

- Run frontend `npm run build`.
- Run backend `npm run build` and `npm test`.
- Search for an artist and track on `/` and verify Deezer result sections.
- Use the search button on `/music` and verify only media-library favorites appear.
- Verify the stats pill and search button share the top row of Медиатека, followed by «Избранное» tracks in one column and the artists grid.
- Add and remove favorites, reopen the page, and verify PostgreSQL-backed local results.
- Open a track from the media library and verify status, results, and lyrics appear on `/music/tracks/:deezerId`.
- Hover a favorite track cover on `/music` or an artist page, start playback, and verify the global bottom player persists across routes and only one track plays at a time.
- Add a track favorite and verify progress updates over the WebSocket, the MP3
  appears in S3, `FavoriteTrack.s3Key` is populated, and analysis results are
  stored on the track row.

## Known limitations

- Favorites are global in the current application; there is no per-user account model.
- Albums and playlists sections are visual placeholders only; no backend or interaction exists yet.
- Deletions are best-effort and return success if no matching record exists.
- Track download, S3 upload, and analysis run asynchronously after the favorite is created.
- Failed downloads/analysis require manual retry; there is no automatic retry policy.
- Automatic-start flags only apply to future download/recovery transitions and do
  not retroactively enqueue existing stopped tracks.
