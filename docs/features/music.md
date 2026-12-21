# Music

## Purpose

Provide Deezer-backed artist and track search plus locally persisted favorites.
Favorite tracks are downloaded and analyzed asynchronously through the Kafka
processing pipeline.

## Current behavior

- `/music` (Медиатека) contains a search button that opens a local media-library search overlay; the same button opens global Deezer search on `/`.
- `/music/artists` and `/music/tracks` are nested favorite-list routes.
- `/music/artists/:id` is the nested artist detail route.
- `/` renders the Home page with the global search button (see [application-shell.md](./application-shell.md)).
- Search requests are proxied through the backend to Deezer.
- Shared music search is implemented in `front/src/shared/ui/music-search` as a custom full-page overlay rather than a shadcn-vue Dialog; the overlay blurs the underlying page while the search body has no modal/card background.
- The closed search control is a compact button with a search icon and label, not an input.
- The open overlay shows a title above the input: `Глобальный поиск` on Home or `Поиск по медиатеке` in Медиатека. The title and input stay sticky while scrolling.
- `scope="deezer"` (Home) searches only Deezer through `GET /music/search?q=` and shows Deezer artists and tracks.
- `scope="library"` (Медиатека) searches only local favorite artists and tracks from `GET /music/favorites`; with an empty query it lists the whole media library.
- Artist-mode search for a single artist was removed; artist detail pages only display saved tracks.
- Results render artists first as a grid of large round avatars with names below, then tracks below in a single-column list.
- Search artist and track results include heart controls for adding/removing favorites.
- Opening search focuses its input. Favorite changes emit `favoritesChanged`; the Медиатека page remounts the active tab content to reload its data.
- Search results show available cover or artist images and primary metadata.
- Users can add/remove artists and tracks from favorites.
- Favorites are loaded from PostgreSQL when the page opens.
- Artist detail route `/music/artists/:id` shows the artist and saved tracks from the media library.
- Saved tracks store the Deezer artist ID and are linked to a favorite artist in PostgreSQL when that artist exists.
- Adding a track favorite saves the favorite immediately and responds without waiting for audio.
- In the background, the track is queued for download through Kafka, then uploaded to S3 under `tracks/<deezerId>/<filename>`. Genre and text analyses are then enqueued independently according to the feature flags on the settings page.
- The favorite track pages subscribe to the `/updates` WebSocket namespace and show download progress, analysis progress/stage, genre results, processed/remaining counts, and a round icon retry button on the failed download stage.
- Each track stage card has per-track round icon play, pause, stop (remove process), and retry buttons for its genre and text analyses, with stopped states shown in the trace. Unstarted analyses show only the play button; analysis controls are hidden until audio is downloaded. Analysis progress bars are not shown for analysis stages; progress appears in the stage title.
- Automatic starting of genre and text analyses after adding a track is controlled by feature flags on the `/settings` page (see [feature-flags.md](./feature-flags.md)). Disabling automatic start does not prevent starting that analysis manually for a specific track.
- Removing a track favorite attempts to remove its S3 object and its PostgreSQL record.
- Favorite track cards with `s3Key` show a native `<audio controls>` player using the direct public S3 URL returned as `publicUrl`.

## Frontend implementation

- Page: `front/src/pages/music/ui/Music.vue`
- Favorite artist page: `front/src/pages/music/ui/MusicArtists.vue`
- Favorite track page: `front/src/pages/music/ui/MusicTracks.vue`
- Artist detail page: `front/src/pages/music/ui/MusicArtist.vue`
- Music route pages only compose widgets; API/loading/removal logic lives in `front/src/widgets/music/ui`.
- Track progress display and per-track stop/start controls: `front/src/widgets/music/ui/TrackStatus.vue`
- Analysis API helpers: `front/src/shared/lib/music-analysis.ts`
- Settings page and feature flag helpers: `front/src/pages/settings/ui/Settings.vue`, `front/src/shared/lib/feature-flags.ts`
- Realtime composable: `front/src/shared/lib/music-realtime.ts`
- Routes: `/music/artists`, `/music/tracks`
- Artist detail route: `/music/artists/:deezerId`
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
- Search for an artist and track and verify both result sections.
- Add and remove favorites, reopen the page, and verify PostgreSQL-backed local results.
- Add a track favorite and verify progress updates over the WebSocket, the MP3
  appears in S3, `FavoriteTrack.s3Key` is populated, and analysis results are
  stored on the track row.

## Known limitations

- Favorites are global in the current application; there is no per-user account model.
- Deletions are best-effort and return success if no matching record exists.
- Track download, S3 upload, and analysis run asynchronously after the favorite is created.
- Failed downloads/analysis require manual retry; there is no automatic retry policy.
- Automatic-start flags only apply to future download/recovery transitions and do
  not retroactively enqueue existing stopped tracks.
