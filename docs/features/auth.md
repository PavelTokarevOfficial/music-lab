# Authentication and access control

## Purpose and scope

Protect the application with email/password login, JWT access tokens, and
rotating refresh tokens. Accounts are identified by role: `ADMIN` can manage
application settings, while `USER` has access to the music application only.
Registration and password recovery are intentionally out of scope; accounts are
managed directly in the database.

## Current behavior

- Two accounts are seeded by `back/prisma/seed.mjs` and by the
  `20261225130000_add_auth_and_shared_tracks` migration:
  - `admin@gmail.com` / `admin` with role `ADMIN`;
  - `user@gmail.com` / `user` with role `USER`.
- Passwords are intentionally stored and compared as plain text for now.
- The login page at `/login` accepts email and password. A successful login
  stores the access and refresh tokens in `localStorage` and redirects to the
  originally requested route (or `/`).
- All API routes require a valid `Authorization: Bearer <accessToken>` header
  except `POST /auth/login`, `POST /auth/refresh`, `GET /`, and the internal
  worker callback endpoints under `/internal/*`.
- Access tokens expire after 15 minutes by default; refresh tokens expire after
  30 days. `POST /auth/refresh` rotates the refresh token and revokes the
  previous one. Reusing a revoked refresh token revokes all of the user's
  active refresh tokens.
- The frontend API client automatically attaches the access token and retries
  one failed (`401`) request after refreshing the token. If refresh fails, the
  session is cleared and the user is redirected to `/login`.
- The frontend query cache is cleared on login, logout, explicit session clear,
  failed session restore, and unauthorized-triggered session clear, so cached
  data never leaks between accounts (see [request-caching.md](./request-caching.md)).
- The header shows an icon-only user button (no email, no logout) that opens
  `/profile`. The profile page shows a basic user card with the signed-in
  email, role, and the logout button. The «Настройки» link and nested
  `/settings/*` routes are available only to `ADMIN`; the feature-flags and
  admin all-tracks API routes return `403` for non-admin users. The
  `GET /music/vector-map` endpoint is available to all authenticated users.
- Real-time `/updates` WebSocket connections require the access token in the
  Socket.IO handshake (`auth.token`), and each client joins a personal room.
  Music snapshots and track progress are emitted only to users who own the
  related track.
- Music library endpoints and per-user track lists are scoped to the
  authenticated user. Tracks themselves are shared: downloading and analysis
  metadata live once per Deezer track, while each user has their own list of
  tracks. Seeding does not assign existing tracks to accounts; a track is
  linked to a user only when that user adds it to their library.

## API contract

- `POST /auth/login` with `{ email, password }` returns
  `{ accessToken, refreshToken, expiresIn, tokenType: "Bearer", user: { id, email, role } }`.
  Invalid credentials return `401`; missing fields return `400`.
- `POST /auth/refresh` with `{ refreshToken }` returns the same token payload
  with a new access and refresh token.
- `POST /auth/logout` with `{ refreshToken }` (authenticated) revokes that
  refresh token (or all of the user's tokens when omitted) and returns `204`.
- `GET /auth/me` (authenticated) returns `{ id, email, role }`.
- Protected endpoints return `401` when the token is missing or invalid and
  `403` when the user lacks the required role.

## Frontend implementation

- Auth store: `front/src/features/auth/model/use-auth.ts`
- Public barrel: `front/src/features/auth/index.ts`
- Auth API helpers and token storage: `front/src/shared/api/auth.ts`,
  `front/src/shared/api/client.ts`
- Login page: `front/src/pages/login/ui/LoginPage.vue`
- Route guards and admin-only `/settings` parent meta:
  `front/src/app/routes/index.ts`
- Unauthorized handler wiring: `front/src/app/app.ts`
- Header user-icon link and admin-only «Настройки» link:
  `front/src/widgets/header/ui/Header.vue`
- Profile page with user card and logout:
  `front/src/pages/profile/ui/ProfilePage.vue`
- Nested settings layout and pages:
  `front/src/pages/settings/ui/SettingsLayout.vue`,
  `SettingsFeatureFlagsPage.vue`, `SettingsAllTracksPage.vue`
- WebSocket token handshake: `front/src/shared/api/music-realtime.ts`
- Query cache client and reset helper: `front/src/shared/api/query-client.ts`

## Backend implementation

- Auth module, controller, service, guards, and decorators:
  `back/src/modules/auth/`
- Global `AuthGuard` and `RolesGuard` registration:
  `back/src/modules/auth/auth.module.ts`
- `@Public()` routes: `back/src/app.controller.ts`,
  `back/src/modules/auth/auth.controller.ts`,
  `back/src/modules/music/internal-analysis.controller.ts`,
  `back/src/modules/music/internal-text-analysis.controller.ts`
- Admin-only feature flags: `back/src/modules/feature-flags/feature-flags.controller.ts`
- Admin all-tracks list, retry, analysis control, and permanent delete:
  `back/src/modules/music/music.controller.ts` (`@Roles('ADMIN')` routes)
- Schema models/enums: `User`, `UserRole`, `RefreshToken`,
  `back/prisma/schema.prisma`
- Migration and seed: `back/prisma/migrations/20261225130000_add_auth_and_shared_tracks/migration.sql`,
  `back/prisma/seed.mjs`
- Environment variables: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
  `JWT_ACCESS_TTL_SECONDS`, `JWT_REFRESH_TTL_SECONDS`

## Validation

- Backend: `cd back && npm test && npm run build`.
- Frontend: `cd front && npm run build`.
- Verify `/login` rejects wrong credentials and signs in the two seeded
  accounts.
- Verify unauthenticated API requests return `401` and `user@gmail.com` gets
  `403` from `/feature-flags` and `/music/admin/tracks` while `admin@gmail.com`
  succeeds; `user@gmail.com` gets `200` from `/music/vector-map`.
- Verify the access token refreshes transparently after expiry and logout
  invalidates the refresh token.
- Verify the header user icon opens `/profile`, logout is only on the profile
  page, and `user@gmail.com` does not see «Настройки» and is redirected away
  from `/settings` and its child routes.
- Log out and sign in as another account; verify cached favorites, settings,
  and pages from the previous session are cleared and the new account requests
  its own data.

## Known limitations

- Passwords are stored and verified in plain text by explicit temporary
  decision; replace with password hashing before production use.
- No registration, email confirmation, or password recovery flows exist.
- Access tokens are stateless and remain valid until expiry after logout;
  refresh tokens are revoked.
- Realtime sockets authenticate on connection/reconnection; an already
  connected socket is not reauthenticated when the access token refreshes, but
  a reconnect performs the handshake with the latest stored access token.
- Favorite artists and playlists remain global; only track lists are
  per-user.
