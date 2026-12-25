---
name: Component Design
description: Use when designing, building, refactoring, or reviewing Vue components — props, emits, slots, v-model, composition, styling, and component boundaries. Covers typed <script setup> components and where components belong in FSD layers, using local Vue and FSD documentation.
---

# Component Design

## When to use

Creating a new `.vue` component, changing a component's API (props/emits/slots),
splitting a large component, or reviewing component boundaries and reuse.

## Non-negotiable rules

- Vue 3 `<script setup lang="ts">` with Composition API only.
- Type every prop, emit, slot payload, and `v-model` contract. Prefer type-based
  `defineProps` / `defineEmits` / `defineModel`; use `withDefaults` when defaults
  are needed.
- Props are read-only and flow down; mutations flow up via typed emits or
  `v-model`. Do not mutate props.
- Use slots to compose independent features/slices instead of cross-importing
  (Vue equivalent of render props in FSD).
- No business logic or API calls in `shared/ui` primitives.
- Component placement follows FSD 2.1:
  - reusable, business-agnostic UI → `shared/ui/<name>/` with its own `index.ts`;
  - reusable business UI/action → appropriate layer/slice (`entities`, `features`);
  - screen-specific UI → keep it inside the page slice; do not extract a
    component/abstraction "just in case".
- Reuse existing components and styles before introducing a new one.
- Follow the official style guide priority order (essential → strongly
  recommended → recommended → use with caution).
- Do not edit `docs/references/`.

## Workflow

1. Check existing components in `front/src/shared/ui` and the affected
   page/widget/feature slice, plus the affected `docs/features/*.md`.
2. Read the matching local docs below before deciding the component API.
3. Design the smallest typed API (props, emits, slots, `v-model`) that covers
   the use case.
4. Implement, verify with `npm run build` from `front/`, and update feature docs.

## Local Vue documentation

Base path: `docs/references/vue/`.

| Topic | Local document |
| --- | --- |
| Component basics | [`guide/essentials/component-basics.md`](../../../docs/references/vue/guide/essentials/component-basics.md) |
| Props | [`guide/components/props.md`](../../../docs/references/vue/guide/components/props.md) |
| Events (`defineEmits`) | [`guide/components/events.md`](../../../docs/references/vue/guide/components/events.md) |
| Slots | [`guide/components/slots.md`](../../../docs/references/vue/guide/components/slots.md) |
| `v-model` / `defineModel` | [`guide/components/v-model.md`](../../../docs/references/vue/guide/components/v-model.md) |
| Fallthrough attributes | [`guide/components/attrs.md`](../../../docs/references/vue/guide/components/attrs.md) |
| Component registration | [`guide/components/registration.md`](../../../docs/references/vue/guide/components/registration.md) |
| Async components | [`guide/components/async.md`](../../../docs/references/vue/guide/components/async.md) |
| Provide/inject | [`guide/components/provide-inject.md`](../../../docs/references/vue/guide/components/provide-inject.md) |
| Template refs | [`guide/essentials/template-refs.md`](../../../docs/references/vue/guide/essentials/template-refs.md) |
| Event handling | [`guide/essentials/event-handling.md`](../../../docs/references/vue/guide/essentials/event-handling.md) |
| Forms | [`guide/essentials/forms.md`](../../../docs/references/vue/guide/essentials/forms.md) |
| Single-file components | [`guide/scaling-up/sfc.md`](../../../docs/references/vue/guide/scaling-up/sfc.md) |
| `<script setup>` reference | [`api/sfc-script-setup.md`](../../../docs/references/vue/api/sfc-script-setup.md) |
| Component instance API | [`api/component-instance.md`](../../../docs/references/vue/api/component-instance.md) |
| Typing props/emits | [`guide/typescript/composition-api.md`](../../../docs/references/vue/guide/typescript/composition-api.md) |
| Style guide | [`style-guide/index.md`](../../../docs/references/vue/style-guide/index.md), [`rules-essential.md`](../../../docs/references/vue/style-guide/rules-essential.md), [`rules-strongly-recommended.md`](../../../docs/references/vue/style-guide/rules-strongly-recommended.md), [`rules-recommended.md`](../../../docs/references/vue/style-guide/rules-recommended.md), [`rules-use-with-caution.md`](../../../docs/references/vue/style-guide/rules-use-with-caution.md) |
| Accessibility | [`guide/best-practices/accessibility.md`](../../../docs/references/vue/guide/best-practices/accessibility.md) |
| Performance (incl. `v-memo`, lazy components) | [`guide/best-practices/performance.md`](../../../docs/references/vue/guide/best-practices/performance.md) |
| Security | [`guide/best-practices/security.md`](../../../docs/references/vue/guide/best-practices/security.md) |

## Local FSD documentation

Base path: `docs/references/fsd/`.

| Topic | Local document |
| --- | --- |
| Layer definitions (`shared/ui`, entities, features, pages) | [`reference/layers.mdx`](../../../docs/references/fsd/reference/layers.mdx) |
| Public API rule and shared/ui barrels | [`reference/public-api.mdx`](../../../docs/references/fsd/reference/public-api.mdx) |
| Layouts and where they belong | [`guides/examples/page-layout.mdx`](../../../docs/references/fsd/guides/examples/page-layout.mdx) |
| Composing slices with Vue slots instead of cross-imports | [`guides/issues/cross-imports.mdx`](../../../docs/references/fsd/guides/issues/cross-imports.mdx) |
| Pages-first decomposition (2.1) | [`guides/migration/from-v2-0.mdx`](../../../docs/references/fsd/guides/migration/from-v2-0.mdx) |

## Project specifics

- Use **shadcn-vue** and its CLI for UI primitives. `front/components.json`
  maps components to `front/src/shared/ui/`, which already has primitives
  (`button`, `input`, `dialog`, `dropdown-menu`, `table`, etc.) with
  per-component `index.ts`. From `front/`, add missing components with
  `npx shadcn-vue@latest add <component>` (use `--yes` non-interactively), then
  reuse them via `@/shared/ui/<component>`. Do not hand-roll a primitive that
  shadcn-vue provides; adapt generated files to project rules such as the
  no-shadows rule.
- `front/src/entities/<name>/ui/` holds reusable dumb presentational components
  (lists, cards, grids, status blocks) that receive data, loading/error state,
  and callbacks via props/emits; `front/src/features/` holds cross-page
  interactions; `front/src/pages/` route-level screens compose and position
  these components without inline lists or async-state markup.
