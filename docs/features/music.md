# Music

## Purpose

Provide Deezer-backed artist and track search plus locally persisted favorites.

## Current behavior

- `/music` contains a unified search field for artists and tracks.
- `/music/artists` and `/music/tracks` are nested favorite-list routes.
- `/music/artists/:id` is the nested artist detail route.
- Search requests are proxied through the backend to Deezer.
- Shared music search is implemented in `front/src/shared/ui/music-search` as a custom full-page overlay rather than a shadcn-vue Dialog; the overlay blurs the underlying page while the search body has no modal/card background.
- Artist results use large images with names below, without artist-card backgrounds.
- The overlay search input is translucent and blurred for readable sticky scrolling; native search cancel controls are hidden and only the close control is shown.
- Search artist and track results include heart controls for adding/removing favorites.
- Opening search focuses its input. Favorite changes emit `favoritesChanged`, and favorite list pages reload their data in response.
- Artist detail pages subscribe to `favoritesChanged('tracks')` and reload their saved track list.
- On `/music/artists`, results distinguish favorite/database artists and tracks from Deezer search results.
- On `/music/artists/:id`, the search surface initially shows Deezer popular tracks for that artist and replaces them with track search results while typing.
- Search results show available cover or artist images and primary metadata.
- Users can add/remove artists and tracks from favorites.
- Favorites are loaded from PostgreSQL when the page opens.
- Artist detail route `/music/artists/:id` shows the artist and saved tracks from the media library.
- Artist detail track cards are metadata-only; Deezer previews/audio players are not shown because tracks cannot yet be attached to media-library audio.
- Saved tracks store the Deezer artist ID and are linked to a favorite artist in PostgreSQL when that artist exists.
- Adding a track favorite saves the favorite immediately and responds without waiting for audio.
- In the background, the track title and artist name are sent to the internal yt-dlp downloader.
- The downloaded shared-volume file is uploaded to S3 under `tracks/<deezerId>/<filename>` and
  the resulting key is stored in `FavoriteTrack.s3Key`.
- Removing a track favorite attempts to remove its S3 object and its PostgreSQL record.
- Favorite track cards with `s3Key` show a native `<audio controls>` player using the direct
  public S3 URL returned as `publicUrl`.

## Frontend implementation

- Page: `front/src/pages/music/ui/Music.vue`
- Favorite artist page: `front/src/pages/music/ui/MusicArtists.vue`
- Favorite track page: `front/src/pages/music/ui/MusicTracks.vue`
- Artist detail page: `front/src/pages/music/ui/MusicArtist.vue`
- Music route pages only compose widgets; API/loading/removal logic lives in `front/src/widgets/music/ui`.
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
- Prisma models: `FavoriteArtist`, `FavoriteTrack`
- Download integration: internal `DownloadsService`, shared downloads volume, and `S3Service`

## API contract

Search returns `{ artists, tracks }` from Deezer. Favorites return `{ artists, tracks }`
from PostgreSQL. Favorite records are keyed by unique Deezer IDs; add operations
upsert metadata rather than creating duplicates.
Tracks store `artistDeezerId` from Deezer's nested `artist.id`. PostgreSQL also has an
optional relation between `FavoriteTrack.artistDeezerId` and `FavoriteArtist.deezerId`;
the relation is populated when the artist is present in favorites. Existing or non-favorite
artists are matched in artist detail responses using the track metadata fallback.
Adding a favorite track requires an artist name. The favorite is created and the request
returns immediately; download and S3 upload continue in the background, then `s3Key` is
stored on the favorite. Downloader or S3 failures are logged and do not prevent the favorite
record from being created.

## Validation

- Run frontend `npm run build`.
- Run backend `npm run build`.
- Search for an artist and track and verify both result sections.
- Add and remove favorites, reopen the page, and verify PostgreSQL-backed local results.
- Add a track favorite and verify that the internal yt-dlp service receives title and artist,
  the shared-volume file appears in S3, and `FavoriteTrack.s3Key` is populated.

## Known limitations

- Favorites are global in the current application; there is no per-user account model.
- Deletions are best-effort and return success if no matching record exists.
- Track download and S3 upload run asynchronously after the favorite is created.
