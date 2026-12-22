---
name: API Integration
description: Use when adding or changing frontend-backend interaction in front/ — API clients, endpoints, DTO types, data mapping, loading/error handling, or realtime/socket integration. Points to local FSD API guidance and Vue documentation, and keeps contracts synced with docs/features.
---

# API Integration

## When to use

Calling a backend endpoint from `front/`, defining request/response types, adding
loading/error handling, integrating WebSocket/realtime updates, or changing an
API contract.

## Non-negotiable rules

- Type all request/response contracts and service functions. Keep backend and
  frontend contracts synchronized and documented in `docs/features/`.
- Place shared request logic in `shared/api` (client + endpoint functions +
  DTO types) per FSD. Request functions used only by one slice belong in that
  slice's `api` segment.
- Do not prematurely move API calls or response types into `entities`; map
  backend DTOs to frontend needs in the `api` segment or a dedicated mapper.
- Keep UI, API, model, and business logic separated. Components should consume
  composables/functions, not scatter raw `fetch`/socket calls.
- Use environment-based API configuration (Vite env) rather than hardcoding new
  hosts. Inspect existing configuration before adding variables.
- Every user-facing asynchronous operation needs loading and error states.
- Handle stale/async results safely (cancellation, request ids, or guards) when
  responses can arrive out of order.
- Do not add speculative client wrappers or abstractions; reuse the existing
  client/config if one exists, otherwise introduce the smallest shared client.
- Do not edit `docs/references/`.

## Workflow

1. Read the affected `docs/features/*.md` and the backend controller/contract
   in `back/src` to confirm the exact request/response shape.
2. Inspect existing `front/src/shared/api` (if present), `shared/lib`, and the
   slice's `api` segment before adding anything.
3. Read the local FSD API guidance and relevant Vue sections below.
4. Implement typed request functions + mapping + composable usage with
   loading/error states.
5. Update `docs/features/<feature>.md` (API contract, files, behavior) and
   `back/AGENTS.md`-governed backend docs if the contract changes.
6. Run `npm run build` from `front/`; run backend tests when the backend changed.

## Local FSD documentation

Base path: `docs/references/fsd/`.

| Topic | Local document |
| --- | --- |
| Handling API requests: `shared/api` vs slice `api` | [`guides/examples/api-requests.mdx`](../../../docs/references/fsd/guides/examples/api-requests.mdx) |
| Types, validation, DTOs | [`guides/examples/types.mdx`](../../../docs/references/fsd/guides/examples/types.mdx) |
| Authentication example | [`guides/examples/auth.mdx`](../../../docs/references/fsd/guides/examples/auth.mdx) |
| Server state libraries and shared cache keys | [`guides/tech/with-react-query.mdx`](../../../docs/references/fsd/guides/tech/with-react-query.mdx) |
| Segment responsibilities (`api`, `model`, `lib`) | [`reference/slices-segments.mdx`](../../../docs/references/fsd/reference/slices-segments.mdx) |
| Layer definitions and `shared` API | [`reference/layers.mdx`](../../../docs/references/fsd/reference/layers.mdx) |
| Keeping API out of entities prematurely | [`guides/issues/excessive-entities.mdx`](../../../docs/references/fsd/guides/issues/excessive-entities.mdx) |
| Public API rule for exported API functions/types | [`reference/public-api.mdx`](../../../docs/references/fsd/reference/public-api.mdx) |

## Local Vue documentation

Base path: `docs/references/vue/`.

| Topic | Local document |
| --- | --- |
| Lifecycle (initial fetching, cleanup) | [`guide/essentials/lifecycle.md`](../../../docs/references/vue/guide/essentials/lifecycle.md) |
| Watchers and cleanup for async side effects | [`guide/essentials/watchers.md`](../../../docs/references/vue/guide/essentials/watchers.md) |
| Computed derived view state | [`guide/essentials/computed.md`](../../../docs/references/vue/guide/essentials/computed.md) |
| Composables for data fetching | [`guide/reusability/composables.md`](../../../docs/references/vue/guide/reusability/composables.md) |
| Async components | [`guide/components/async.md`](../../../docs/references/vue/guide/components/async.md) |
| Security (XSS, untrusted content) | [`guide/best-practices/security.md`](../../../docs/references/vue/guide/best-practices/security.md) |
| Testing | [`guide/scaling-up/testing.md`](../../../docs/references/vue/guide/scaling-up/testing.md) |
| TypeScript typing | [`guide/typescript/overview.md`](../../../docs/references/vue/guide/typescript/overview.md), [`guide/typescript/composition-api.md`](../../../docs/references/vue/guide/typescript/composition-api.md) |
| Production error reference | [`error-reference/index.md`](../../../docs/references/vue/error-reference/index.md) |

## Project specifics

- Shared HTTP client, music API endpoints/DTOs, and realtime composable:
  `front/src/shared/api/client.ts`, `music.ts`, `music-realtime.ts`.
- Slice-local API segments: `front/src/pages/music/api/` (track actions,
  lyrics) and `front/src/pages/settings/api/feature-flags.ts`.
- Router and route definitions are in `front/src/app/routes/index.ts`.
- Feature contracts and implemented behavior are described in
  `docs/features/` — update the affected document in the same change.

## Review checklist

- [ ] Request/response types match the backend contract.
- [ ] Shared vs slice-local API placement follows FSD.
- [ ] Loading, error, and empty states exist for user-facing calls.
- [ ] Environment config used instead of hardcoded hosts.
- [ ] Feature docs and backend contract docs updated together.
