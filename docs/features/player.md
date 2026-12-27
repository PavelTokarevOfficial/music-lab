# Audio player

## Purpose

Provide one application-wide audio player with a play queue that keeps playing
across route changes and ensures only one track plays at a time.

## Current behavior

- A single Pinia player store holds the current track, playback queue, current
  queue index, playback state, current time, duration, volume, loading state,
  and playback error.
- `PlayerProvider` wraps the whole application (header, routed page, and
  toaster) in `App.vue` and owns the single shared `<audio>` element.
- Track lists show a play button overlay when hovering a track cover; pressing
  it loads the track into the player store and starts playback.
- The currently playing track is highlighted in chart and library track lists
  with an amber-tinted card, border, and warmer title/metadata colors. Pausing
  playback removes the active highlight.
- Home chart tracks play Deezer's 30-second preview through the same global
  player until the track is favorited and downloaded; preview tracks are marked
  «предпросмотр» and do not link to the local track detail page. Once a track is
  added to favorites, its list row loses the «Предпросмотр» badge, shows
  processing statuses, and switches to the downloaded `publicUrl` in the global
  player as soon as realtime updates provide it (preview still works as a
  fallback while the audio is processing).
- Starting a track from the media library creates the queue from the favorite
  tracks list; starting a track from an artist page creates the queue from that
  artist's tracks. Only tracks with a `publicUrl` are added to the queue.
- Clicking a point in the Home vector representation chart starts that track in
  the global player, using all map points with a `publicUrl` as the queue;
  selecting a nearest-track neighbor does the same, and points without
  `publicUrl` show a disabled play button and explanation.
- Starting a track row in the admin `/settings/tracks` list creates the queue
  from the currently loaded all-tracks list items; starting playback from the
  nested admin track detail page `/settings/tracks/:deezerId` plays that track
  in the global player just like the media-library track detail page.
- When a track ends, the next track in the queue starts automatically. When the
  last track ends, playback stops on that track.
- Tracks whose audio is not ready (`publicUrl` is empty) show a disabled play
  button with an explanatory tooltip.
- The track detail hero play button starts/pauses the track in the global
  player, shows a loading spinner while audio starts, and reflects the active
  playing state of the current track. On the track detail page, when this track
  is playing, the lyrics card switches to an immersive centered mode: all lines
  keep the same base font size and layout width (stable wrapping), while the
  line matching `currentTime` is enlarged and centered via CSS
  `transform: scale()`, neighboring lines shrink, fade and blur with distance
  (opacity-only fade animation), vertical gaps are increased so scaled lines do
  not overlap, and the active line scrolls to the vertical center of the card. Lyrics scroll inside the shared `ScrollArea` with a subtle custom
  translucent thumb instead of native scrollbars, keeping the scrollbar
  consistent across macOS, Windows, and browsers. When paused or not loaded,
  lyrics remain a readable compact list. The
  lyrics card can also be expanded fullscreen from its top-right button; the
  same playing/paused lyric behavior is kept in the enlarged centered view, and
  `Escape` or the same button collapses it back.
- When a track is loaded, a centered floating bottom player bar appears with
  cover, title (linking to the track detail page), artist, previous/play/next
  controls with play centered and elapsed/total time next to them, a queue
  button, and a mute toggle with a volume slider popup above the icon. There is
  no close button; the track stays loaded and can be paused.
- The queue dialog shows queued tracks with the current track highlighted;
  clicking a track plays it, each row has a remove button, and the dialog has a
  clear-queue action. Clearing the queue stops playback and hides the player.
- Playback progress fills the player background from left to right; a thin
  seek line appears at the top edge of the player on hover and supports
  seeking.
- Navigating between routes does not interrupt playback.
- A single audio element is used for all tracks, so starting another track
  replaces the current one and never plays two tracks simultaneously.

## Frontend implementation

- Pinia registration: `front/src/app/app.ts` (`createPinia()` installed before
  the router). `@vue/devtools-api` is used by Pinia for Vue DevTools
  integration; no additional app-level setup is required.
- Root provider wrapper: `front/src/app/App.vue`
- Player widget slice: `front/src/widgets/player/`
  - `model/player-store.ts` — `usePlayerStore` Pinia store and the minimal
    `PlayerTrack` contract used by playback and the queue
  - `model/use-player-audio.ts` — composable that synchronizes the shared audio
    element with store state (source loading, play/pause, volume, time, seek,
    and end/error handling)
  - `ui/PlayerProvider.vue` — provider wrapper that renders the shared audio
    element and player bar
  - `ui/PlayerBar.vue` — fixed bottom player UI
  - `ui/PlayerQueueDialog.vue` — queue dialog built on shared `Dialog`
    primitives
  - `index.ts` — public API
- Track list play overlay: `front/src/entities/track/ui/TrackList.vue` and
  `front/src/entities/track/ui/ChartTrackList.vue` (emit `play` and `pause`)
- Pages using playback: `front/src/pages/home/ui/Home.vue`,
  `front/src/pages/music/ui/Music.vue`, `MusicTrack.vue`, and the shared
  catalog list/detail pages in `front/src/pages/music/ui/` (tracks, artists,
  albums, playlists) with their model composables (`use-media-library.ts`,
  `use-home.ts`, `use-home-catalog.ts`, `use-library-catalog.ts`,
  `use-deezer-track-actions.ts`, `use-artist-detail.ts`, `use-album-detail.ts`,
  `use-playlist-detail.ts`, `use-genre-detail.ts`) calling
  `player.playFromQueue(queue, track)` with
  the active list; the Home vector map panel uses
  `front/src/pages/home/model/use-vector-map.ts` to play map points; the admin
  all-tracks page uses `front/src/pages/settings/model/use-admin-tracks.ts`;
  Home/Deezer contexts map preview URLs and favorite
  public URLs through `use-deezer-track-actions.ts` (and `use-home.ts` on Home), which
  also subscribe to realtime track updates so favorite statuses and downloaded
  URLs stay current
- Shared track DTO: `front/src/shared/api/music.ts`
  (`FavoriteTrackProgress` structurally satisfies `PlayerTrack`, including
  `publicUrl`)

## UI contract

- Track list: hovering the cover reveals a centered play button; clicking emits
  `play` with the track. For the currently playing track the hover overlay shows
  a pause button instead and clicking emits `pause`. The button is disabled when
  `publicUrl` is absent and the track is not the current playing track. The same
  play/pause hover behavior applies to Home chart tracks. While a track is
  playing, its row/card receives the amber active highlight in both library
  (`TrackList`) and Deezer (`ChartTrackList`) lists. Deezer list rows for tracks
  not yet added to favorites show a small «Предпросмотр» badge next to the
  title; added favorite rows show inline processing status icons and no preview
  badge.
- Bottom bar: centered floating bar near the bottom of the viewport with the
  same translucent background (`bg-zinc-900/10`), subtle border, and backdrop
  blur as the header; visible only while a track is loaded.
- Bottom bar layout: track info on the left, centered previous/play/next
  controls with play strictly centered in the bar, and elapsed/total time beside
  the controls (hidden on narrow screens). Queue and volume icons sit on the
  right.
- Volume slider appears in a floating popup with a solid dark background above
  the volume icon on hover or focus, with a short close delay so the pointer can
  move from the icon to the slider; revealing it does not shift the play button
  or other controls.
- Queue icon opens the queue dialog; queue rows allow jumping to a track or
  removing it, and the footer has a full-width «Очистить очередь» button. The
  dialog uses a rounded translucent panel with a dimmed blurred overlay and a
  round translucent close button.
- Hovering the player reveals the top seek line; the progress fill in the bar
  background is always visible.
- The player has no close button; it remains visible with the current track
  unless the queue is cleared.
- The page content receives bottom padding while the player bar is visible so
  the last row is not covered.

## Backend implementation

Not applicable. Playback uses the public S3 track URL already returned by the
music API as `publicUrl`.

## Validation

- Run `npm run build` in `front/`.
- Open `/music`, hover a favorite track cover, click play, and verify the bottom
  player appears and starts playback.
- Hover the cover of the playing track on `/music`, `/music/tracks`,
  `/music/artists/:id`, `/`, `/tracks`, `/artists/:id`, `/albums/:id`,
  `/charts/:id`, and `/genres/:id` and verify the overlay shows pause and
  pauses playback.
- Navigate to `/music/artists/:id`, `/music/albums/:albumId`,
  `/music/playlists/:deezerId`, `/music/tracks/:deezerId`, `/artists/:id`,
  `/albums/:id`, `/charts/:id`, `/`, and `/settings` while playing and verify
  playback continues.
- Start another track from a list and verify the previous track stops and only
  one audio element is playing.
- Start a track from `/music`, let it finish, and verify the next favorite
  track starts automatically; verify the same on an artist page using that
  artist's queue.
- Use previous/next controls and verify play stays centered; verify the queue
  dialog opens, jumps to a track, removes a row, and clears the queue (stopping
  playback and hiding the bar).
- Hover the player to reveal the top seek line, hover the volume icon to reveal
  the slider above it without shifting controls, and verify mute toggle works.
- Verify tracks without `publicUrl` cannot be started from the list.
- Open `/music/tracks/:deezerId`, click the hero play button, and verify
  playback starts in the bottom player, the button switches to pause/spinner
  states, and pausing/resuming keeps both controls in sync.
- Start playback from Home, `/tracks`, `/music`, `/music/tracks`, artist, album,
  chart, or genre pages and verify the playing track row is highlighted with the
  amber active style and the highlight disappears when playback pauses or moves
  to another track.
- Open `/` as any authenticated user, click a point in the vector map, and
  verify the track starts in the bottom player with the map points as the
  queue; verify the selected playing point is highlighted and its play/pause
  button toggles playback. Verify the same on `/settings/tracks` row play
  buttons for the admin all-tracks list and on the hero play button of
  `/settings/tracks/:deezerId`.

## Known limitations

- Queue is built from the list where playback started and is not persisted;
  there is no shuffle or repeat mode.
- Playback state is not persisted across full page reloads.
- Volume is not persisted across full page reloads.
- Mobile full-screen player is not implemented.
