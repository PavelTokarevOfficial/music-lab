---
name: State Management
description: Use when managing reactive state in Vue — refs, reactive, computed, watchers, composables, provide/inject, or deciding where state and business logic should live (component, slice model, shared lib). Uses local official Vue and FSD documentation.
---

# State Management

## When to use

Adding or refactoring reactive state, derived values, side effects, composables,
or deciding where shared state/business logic should live in `front/`.

## Non-negotiable rules

- Vue 3 Composition API with TypeScript only.
- Keep state as local as possible. Promote state to a slice `model` segment or
  `shared/lib` only when it is genuinely shared or reusable.
- Use `computed` for derived state; do not mirror derived values into refs or
  use `watch` where `computed` is enough.
- Use `watch`/`watchEffect` for side effects only, with proper cleanup.
- Extract reusable stateful logic into `use*` composables; see slice `model`
  segments (for example `front/src/pages/music/model/` and
  `front/src/pages/settings/model/`) and `front/src/features/` for examples.
- Do not add a global store library (e.g. Pinia) or new abstraction without a
  concrete need; prefer composables and scoped state first.
- Segment responsibilities in FSD:
  - `model` — schemas, interfaces, stores, business logic of the slice;
  - `api` — backend interactions and response mapping;
  - `lib` — slice-internal library code;
  - `shared/lib` — business-agnostic reusable logic/composables.
- Keep business logic in composables/models and out of page views and dumb
  presentational components.
- Do not edit `docs/references/`.

## Workflow

1. Read the affected `docs/features/*.md` document and inspect existing
   composables/stores in `front/src`.
2. Read the local Vue reactivity/composables sections below before choosing an
   approach.
3. Choose the narrowest scope that works: component ref → slice `model` →
   `shared/lib`.
4. Add tests/verification where practical, run `npm run build` from `front/`,
   and update feature docs when behavior changes.

## Local Vue documentation

Base path: `docs/references/vue/`.

| Topic | Local document |
| --- | --- |
| Reactivity fundamentals | [`guide/essentials/reactivity-fundamentals.md`](../../../docs/references/vue/guide/essentials/reactivity-fundamentals.md) |
| Computed properties | [`guide/essentials/computed.md`](../../../docs/references/vue/guide/essentials/computed.md) |
| Watchers | [`guide/essentials/watchers.md`](../../../docs/references/vue/guide/essentials/watchers.md) |
| Lifecycle hooks | [`guide/essentials/lifecycle.md`](../../../docs/references/vue/guide/essentials/lifecycle.md) |
| Template refs | [`guide/essentials/template-refs.md`](../../../docs/references/vue/guide/essentials/template-refs.md) |
| Composables | [`guide/reusability/composables.md`](../../../docs/references/vue/guide/reusability/composables.md) |
| State management | [`guide/scaling-up/state-management.md`](../../../docs/references/vue/guide/scaling-up/state-management.md) |
| Reactivity in depth | [`guide/extras/reactivity-in-depth.md`](../../../docs/references/vue/guide/extras/reactivity-in-depth.md) |
| Composition API FAQ | [`guide/extras/composition-api-faq.md`](../../../docs/references/vue/guide/extras/composition-api-faq.md) |
| Provide/inject | [`guide/components/provide-inject.md`](../../../docs/references/vue/guide/components/provide-inject.md) |
| Reactivity core API | [`api/reactivity-core.md`](../../../docs/references/vue/api/reactivity-core.md) |
| Reactivity utilities | [`api/reactivity-utilities.md`](../../../docs/references/vue/api/reactivity-utilities.md) |
| Advanced reactivity | [`api/reactivity-advanced.md`](../../../docs/references/vue/api/reactivity-advanced.md) |
| Setup and lifecycle API | [`api/composition-api-setup.md`](../../../docs/references/vue/api/composition-api-setup.md), [`api/composition-api-lifecycle.md`](../../../docs/references/vue/api/composition-api-lifecycle.md) |
| Typing composables | [`guide/typescript/composition-api.md`](../../../docs/references/vue/guide/typescript/composition-api.md) |

## Local FSD documentation

Base path: `docs/references/fsd/`.

| Topic | Local document |
| --- | --- |
| Segments (`model`, `lib`, `api`, `config`) | [`reference/slices-segments.mdx`](../../../docs/references/fsd/reference/slices-segments.mdx) |
| Layer definitions and responsibilities | [`reference/layers.mdx`](../../../docs/references/fsd/reference/layers.mdx) |
| Pages-first decomposition and deferred extraction | [`guides/migration/from-v2-0.mdx`](../../../docs/references/fsd/guides/migration/from-v2-0.mdx) |
| Avoiding excessive entities / premature layers | [`guides/issues/excessive-entities.mdx`](../../../docs/references/fsd/guides/issues/excessive-entities.mdx) |
| API vs model placement | [`guides/examples/api-requests.mdx`](../../../docs/references/fsd/guides/examples/api-requests.mdx) |
| Server state libraries (cache keys, shared types) | [`guides/tech/with-react-query.mdx`](../../../docs/references/fsd/guides/tech/with-react-query.mdx) |

## Project specifics

- Existing composables live in slice `model` segments and
  `front/src/features/music-search/model/`; shared realtime is in
  `front/src/shared/api/music-realtime.ts`, and `front/src/shared/lib/utils.ts`
  holds the shared class-name helper. Inspect these before creating a new one.
- No global state-store dependency is currently installed; justify any addition.
