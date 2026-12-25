---
name: Vue 3 Development
description: Use when writing, changing, or reviewing Vue 3 code in front/ — components, templates, TypeScript typing, routing, or framework questions. Enforces Vue 3 Composition API with <script setup lang="ts"> and points to the local official Vue documentation.
---

# Vue 3 Development

## When to use

Any task that touches `front/` or asks about Vue 3 behavior, APIs, or idioms.

## Non-negotiable rules

- Vue 3 with `<script setup lang="ts">` and the **Composition API**. Do not add
  new Options API code.
- Type component props, emits, template refs, composables, and contracts.
- Prefer the existing project patterns and components over new abstractions.
- Read existing architecture and code before implementing; see
  [`front/AGENTS.md`](../../../front/AGENTS.md) and the relevant document in
  [`docs/features/`](../../../docs/features/README.md).
- `docs/references/` is a read-only upstream snapshot. Never edit it.

## Workflow

1. Load the matching skills: `fsd-architecture`, plus `component-design`,
   `state-management`, or `api-integration` as the task requires.
2. Read the affected `docs/features/*.md` document.
3. Open the local Vue documentation sections listed below **before** writing
   code, instead of relying on memory.
4. Inspect the closest existing component/composable and follow its pattern.
5. Make the smallest complete change, then verify from `front/` with
   `npm run build` (and update feature docs when behavior changes).

## Local Vue documentation

Base path: `docs/references/vue/`. Upstream snapshot details and license:
[`docs/references/vue/README.md`](../../../docs/references/vue/README.md).

| Need | Local document |
| --- | --- |
| Framework overview | [`guide/introduction.md`](../../../docs/references/vue/guide/introduction.md) |
| Project setup/quick start | [`guide/quick-start.md`](../../../docs/references/vue/guide/quick-start.md) |
| Reactivity basics | [`guide/essentials/reactivity-fundamentals.md`](../../../docs/references/vue/guide/essentials/reactivity-fundamentals.md) |
| Derived state | [`guide/essentials/computed.md`](../../../docs/references/vue/guide/essentials/computed.md) |
| Side effects | [`guide/essentials/watchers.md`](../../../docs/references/vue/guide/essentials/watchers.md) |
| Lifecycle hooks | [`guide/essentials/lifecycle.md`](../../../docs/references/vue/guide/essentials/lifecycle.md) |
| Template syntax | [`guide/essentials/template-syntax.md`](../../../docs/references/vue/guide/essentials/template-syntax.md) |
| Event handling | [`guide/essentials/event-handling.md`](../../../docs/references/vue/guide/essentials/event-handling.md) |
| Forms / `v-model` | [`guide/essentials/forms.md`](../../../docs/references/vue/guide/essentials/forms.md) |
| Component basics | [`guide/essentials/component-basics.md`](../../../docs/references/vue/guide/essentials/component-basics.md) |
| Template refs | [`guide/essentials/template-refs.md`](../../../docs/references/vue/guide/essentials/template-refs.md) |
| Props / events / slots | [`guide/components/props.md`](../../../docs/references/vue/guide/components/props.md), [`events.md`](../../../docs/references/vue/guide/components/events.md), [`slots.md`](../../../docs/references/vue/guide/components/slots.md) |
| Component `v-model` | [`guide/components/v-model.md`](../../../docs/references/vue/guide/components/v-model.md) |
| Fallthrough attributes | [`guide/components/attrs.md`](../../../docs/references/vue/guide/components/attrs.md) |
| Async components | [`guide/components/async.md`](../../../docs/references/vue/guide/components/async.md) |
| Provide/inject | [`guide/components/provide-inject.md`](../../../docs/references/vue/guide/components/provide-inject.md) |
| Composables | [`guide/reusability/composables.md`](../../../docs/references/vue/guide/reusability/composables.md) |
| State management | [`guide/scaling-up/state-management.md`](../../../docs/references/vue/guide/scaling-up/state-management.md) |
| Routing | [`guide/scaling-up/routing.md`](../../../docs/references/vue/guide/scaling-up/routing.md) |
| Single-file components | [`guide/scaling-up/sfc.md`](../../../docs/references/vue/guide/scaling-up/sfc.md) |
| Testing | [`guide/scaling-up/testing.md`](../../../docs/references/vue/guide/scaling-up/testing.md) |
| Tooling | [`guide/scaling-up/tooling.md`](../../../docs/references/vue/guide/scaling-up/tooling.md) |
| TypeScript with Vue | [`guide/typescript/overview.md`](../../../docs/references/vue/guide/typescript/overview.md), [`guide/typescript/composition-api.md`](../../../docs/references/vue/guide/typescript/composition-api.md) |
| Composition API FAQ | [`guide/extras/composition-api-faq.md`](../../../docs/references/vue/guide/extras/composition-api-faq.md) |
| Reactivity in depth | [`guide/extras/reactivity-in-depth.md`](../../../docs/references/vue/guide/extras/reactivity-in-depth.md) |
| Best practices | [`performance.md`](../../../docs/references/vue/guide/best-practices/performance.md), [`security.md`](../../../docs/references/vue/guide/best-practices/security.md), [`accessibility.md`](../../../docs/references/vue/guide/best-practices/accessibility.md) |
| `<script setup>` reference | [`api/sfc-script-setup.md`](../../../docs/references/vue/api/sfc-script-setup.md) |
| Setup / reactivity / lifecycle APIs | [`api/composition-api-setup.md`](../../../docs/references/vue/api/composition-api-setup.md), [`api/reactivity-core.md`](../../../docs/references/vue/api/reactivity-core.md), [`api/composition-api-lifecycle.md`](../../../docs/references/vue/api/composition-api-lifecycle.md) |
| Utility types | [`api/utility-types.md`](../../../docs/references/vue/api/utility-types.md) |
| Style guide | [`style-guide/index.md`](../../../docs/references/vue/style-guide/index.md) and the four `rules-*.md` files in that folder |
| Production error reference | [`error-reference/index.md`](../../../docs/references/vue/error-reference/index.md) |

## Project specifics

- Routes live in `front/src/app/routes/index.ts`; keep pages lazy-loaded
  unless a documented reason says otherwise.
- UI primitives live in `front/src/shared/ui/<component>/` with a per-component
  `index.ts` public API and come from **shadcn-vue** (`front/components.json`).
  Add missing primitives with `npx shadcn-vue@latest add <component>` from
  `front/` (use `--yes` non-interactively) instead of writing them by hand;
  adapt generated output to project rules such as no shadows.
- Shared API client/endpoints live in `front/src/shared/api/`; business-agnostic
  helpers live in `front/src/shared/lib/`.
- Keep the backend contract in sync with `docs/features/` when a UI change relies
  on API behavior.
