# Frontend request caching

## Purpose and scope

Cache frontend API requests in memory through `@tanstack/vue-query` so
navigating between pages reuses already-loaded music, settings, and lyrics
data instead of issuing the same requests again. Authentication/session
requests remain direct API calls so token refresh and session restore behavior
is unchanged.

## Current behavior

- The frontend installs one shared `QueryClient` through `VueQueryPlugin`.
  Queries use these defaults:
  - `staleTime: 5 minutes`;
  - `gcTime: 30 minutes`;
  - `retry: false`;
  - `refetchOnWindowFocus: false`;
  - `refetchOnReconnect: false`.
- Navigating back to a page whose data is still fresh (for example Home ↔
  Медиатека) renders the cached values immediately and does not repeat the
  corresponding API requests. After `staleTime` expires, a mounted query
  refetches in the background while keeping cached data available.
- Paginated music lists and the admin all-tracks list use cached infinite
  queries. Infinite scroll, load-more progress/error retry, and explicit
  reload/reset behavior remain available. The admin track detail page uses a
  cached `['music', 'admin-track', deezerId]` query so revisiting a track
  within `staleTime` reuses the data.
- Music mutations update the shared cache immediately with the server
  response: favorite track/artist/playlist add/remove, playlist/track analysis
  start/stop/reset and download retry, admin track analysis/retry, and admin
  permanent track deletion. Admin track detail queries are patched alongside
  admin list rows and removed after permanent deletion. Bulk retry of failed
  admin downloads reloads the admin all-tracks list query to refresh statuses
  and queue stats. Derived lists that cannot be patched locally (library
  albums, album/artist details) are invalidated or reloaded as needed.
- Feature-flag create/update/delete mutations patch the cached feature-flag
  list and drafts directly. The admin all-tracks list caches each
  `limit + search query` key and reloads after permanent deletion so global
  queue stats stay current.
- A single global `/updates` WebSocket connection is registered in `App.vue`
  while the user is authenticated. It applies realtime cache updates to the
  shared queries:
  - `music-updated` replaces the full favorites snapshot (`artists`, `tracks`,
    `playlists`, `queue`) and updates matching library list/detail, admin list,
    and admin detail track queries;
  - `track-progress` merges a single updated track row into cached favorites,
    library, detail, admin lists, and admin track detail queries.
  Because realtime updates patch the cache instead of per-page local state, all
  mounted pages and later cached navigation stay consistent.
- Login, logout, session clear, failed session restore, and unauthorized
  refresh failure cancel and clear the query cache before different session
  data can be shown.
- Query failures still render the existing inline error messages. Retry buttons
  reset/refetch the related cached query. Mutations surface mutation errors
  inline without discarding previously cached data.

## Frontend implementation

- Shared query client and cache reset:
  `front/src/shared/api/query-client.ts`
- Centralized query keys:
  `front/src/shared/api/query-keys.ts`
- Favorites query wrapper:
  `front/src/shared/api/music-queries.ts`
- Cached music mutations:
  `front/src/shared/api/music-mutations.ts`
- Cache patch/invalidation helpers:
  `front/src/shared/api/music-cache.ts`
- Global realtime cache subscription and WebSocket hook:
  `front/src/shared/api/music-realtime.ts`
- Infinite-query pagination wrapper:
  `front/src/shared/lib/use-paginated-query.ts`
- Plugin registration and unauthorized cache clear:
  `front/src/app/app.ts`
- Global realtime cache subscription:
  `front/src/app/App.vue`
- Auth-driven cache reset:
  `front/src/features/auth/model/use-auth.ts`
- Cached page/feature models:
  `front/src/pages/home/model/use-home.ts`,
  `front/src/pages/home/model/use-vector-map.ts`,
  `front/src/pages/music/model/use-track-detail.ts`,
  `front/src/pages/music/model/use-*.ts`,
  `front/src/features/music-search/model/use-music-search.ts`,
  `front/src/pages/settings/model/use-admin-tracks.ts`,
  `front/src/pages/settings/model/use-feature-flags.ts`
- Feature flag query keys:
  `front/src/pages/settings/api/feature-flags.ts`
- Lyrics query key/fetcher:
  `front/src/pages/music/api/lyrics.ts`

## Backend implementation

No new backend endpoints are required. The frontend consumes the existing
music, admin, feature-flag, and lyrics endpoints and the existing
`music-updated` / `track-progress` WebSocket events documented in
[music.md](./music.md) and [track-processing.md](./track-processing.md).

## Validation

- Run `cd front && npm run build && npm run lint:fsd`.
- Open Home, wait for data, navigate to Медиатека and back to Home within
  `staleTime`; verify no repeated `/api/music/*` data requests occur and both
  pages render immediately from cache.
- Repeat navigation across media list/detail pages and settings sections;
  verify fresh cached data is reused and no extra requests are sent until a
  query becomes stale or is invalidated.
- Add/remove a favorite track/artist/playlist and verify the UI updates
  immediately from the mutation response, derived lists refresh when needed,
  and cached pages reflect the change when revisited.
- Verify infinite scroll still appends pages, load-more errors can be retried,
  and explicit retry/reload resets the query.
- Verify admin all-tracks search requests are cached per query string, track
  detail queries are reused per Deezer ID, and permanent deletion refreshes the
  list and queue stats; bulk download retry reloads the admin list after
  re-enqueueing tracks.
- Verify feature-flag create, edit, and delete update the table immediately and
  survive revisiting the settings page within the cache lifetime.
- Trigger realtime processing/favorite updates and verify mounted lists and
  detail pages update through the global WebSocket cache subscription.
- Log out and log in as another account; verify cached data is cleared and
  requests for the new session are made instead of showing the previous user's
  data.
- Force a query failure and verify inline error text and the existing retry
  action still work.

## Known limitations

- The cache is in memory per browser tab and is not persisted across full page
  reloads.
- Mutations are not applied optimistically before the server responds; cache
  updates happen in mutation success handlers (except realtime updates).
- There is no automatic refetch on window focus or reconnect; non-realtime
  external changes can remain cached for up to `staleTime` (5 minutes) until a
  query is invalidated/refetched or revisited after becoming stale.
- WebSocket broadcast delivery is still process-local on the backend (see
  [track-processing.md](./track-processing.md)).

## Out of scope

- Server-side/HTTP response caching or CDN caching.
- Persisting the query cache to `localStorage` or cross-tab synchronization.
- Offline mode or optimistic mutation rollback.
