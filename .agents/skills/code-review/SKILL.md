---
name: Code Review
description: Use when reviewing changes in this repository — checks Vue 3 Composition API/TypeScript compliance, FSD 2.1 placement and imports, public APIs, absence of unnecessary abstractions, feature documentation sync, and tests. Links to local Vue and FSD reference sections and project rules.
---

# Code Review

## When to use

Reviewing a diff, pull request, or pre-commit change across `front/`, `back/`,
or docs; or self-reviewing before finishing a task.

## Review order

1. **Project rules & feature contract** — [`AGENTS.md`](../../../AGENTS.md),
   [`front/AGENTS.md`](../../../front/AGENTS.md) (if frontend),
   [`back/AGENTS.md`](../../../back/AGENTS.md) (if backend), and the affected
   `docs/features/*.md` plus [`docs/features/README.md`](../../../docs/features/README.md).
2. **Behavior match** — code matches documented behavior; docs updated for
   routes, contracts, files, limitations; no invented behavior.
3. **Architecture (FSD 2.1)** — placement, imports, public APIs, no premature
   slicing/entities, no cross-slice leakage, pages stay compositional.
4. **Vue quality** — `<script setup lang="ts">` + Composition API, typed
   props/emits/slots/composables, correct reactivity, style guide, loading/error
   states.
5. **Scope** — smallest complete change, no unrelated edits, no edits inside
   `docs/references/`, focused tests present.

## Key checks

### Vue / TypeScript

- [ ] Composition API with `<script setup lang="ts">`; no new Options API.
- [ ] Props, emits, slots, `v-model`, refs, and service contracts are typed.
- [ ] Props are not mutated; data flows down, events/`v-model` flow up.
- [ ] `computed` used for derived state; watchers only for side effects with
      cleanup.
- [ ] No `v-if` + `v-for` on the same element; `v-for` has stable keys.
- [ ] No unused reactivity, no stale closures, no leaked listeners/timers.
- [ ] Async user-facing operations have loading and error states.
- [ ] Official style guide priority rules respected.

References:
- [`style-guide/index.md`](../../../docs/references/vue/style-guide/index.md),
  [`rules-essential.md`](../../../docs/references/vue/style-guide/rules-essential.md),
  [`rules-strongly-recommended.md`](../../../docs/references/vue/style-guide/rules-strongly-recommended.md),
  [`rules-recommended.md`](../../../docs/references/vue/style-guide/rules-recommended.md),
  [`rules-use-with-caution.md`](../../../docs/references/vue/style-guide/rules-use-with-caution.md)
- [`api/sfc-script-setup.md`](../../../docs/references/vue/api/sfc-script-setup.md)
- [`guide/typescript/composition-api.md`](../../../docs/references/vue/guide/typescript/composition-api.md)
- [`guide/reusability/composables.md`](../../../docs/references/vue/guide/reusability/composables.md)
- [`guide/components/props.md`](../../../docs/references/vue/guide/components/props.md),
  [`events.md`](../../../docs/references/vue/guide/components/events.md),
  [`slots.md`](../../../docs/references/vue/guide/components/slots.md),
  [`v-model.md`](../../../docs/references/vue/guide/components/v-model.md)
- [`guide/best-practices/performance.md`](../../../docs/references/vue/guide/best-practices/performance.md),
  [`security.md`](../../../docs/references/vue/guide/best-practices/security.md),
  [`accessibility.md`](../../../docs/references/vue/guide/best-practices/accessibility.md)

### FSD 2.1 architecture

- [ ] Layers imported only strictly downward; App/Shared are slice-less.
- [ ] No same-layer cross-slice imports; `entities/*/@x/*` only if deliberate
      and documented; minimize cross-imports.
- [ ] Cross-slice imports go through slice `index.ts` with explicit named
      exports; no `export *`, no deep imports.
- [ ] `shared/ui` and `shared/lib` use per-module public APIs where appropriate.
- [ ] UI / API / model / business logic separated into segments with clear
      responsibilities.
- [ ] Pages are not dumping grounds: reusable logic extracted to lower layers,
      page-only UI kept local; no preemptive entities/slices/abstractions.
- [ ] Items on the same layer grouped only as slice groups with no shared code.
- [ ] Widgets not used where Features/Pages are the better fit; Processes not
      introduced.

References:
- [`get-started/overview.mdx`](../../../docs/references/fsd/get-started/overview.mdx)
- [`reference/layers.mdx`](../../../docs/references/fsd/reference/layers.mdx)
- [`reference/slices-segments.mdx`](../../../docs/references/fsd/reference/slices-segments.mdx)
- [`reference/public-api.mdx`](../../../docs/references/fsd/reference/public-api.mdx)
- [`reference/slice-groups.mdx`](../../../docs/references/fsd/reference/slice-groups.mdx)
- [`guides/migration/from-v2-0.mdx`](../../../docs/references/fsd/guides/migration/from-v2-0.mdx)
- [`guides/issues/cross-imports.mdx`](../../../docs/references/fsd/guides/issues/cross-imports.mdx)
- [`guides/issues/excessive-entities.mdx`](../../../docs/references/fsd/guides/issues/excessive-entities.mdx)
- [`guides/issues/desegmented.mdx`](../../../docs/references/fsd/guides/issues/desegmented.mdx)
- [`guides/examples/page-layout.mdx`](../../../docs/references/fsd/guides/examples/page-layout.mdx)
- [`guides/examples/api-requests.mdx`](../../../docs/references/fsd/guides/examples/api-requests.mdx)

### Project process

- [ ] Reusable UI primitives use shadcn-vue components/CLI rather than
      hand-rolled equivalents, and follow the no-shadows rule.
- [ ] Feature docs, index, routes, endpoints, and limitations updated together.
- [ ] Backend and frontend contracts changed together when a contract changes.
- [ ] Focused tests added/updated; verification commands run (`npm run build`
      in `front/`, backend tests in `back/`).
- [ ] `docs/references/` untouched; no site infrastructure or translations added.
- [ ] No unrelated refactors or unnecessary abstractions.

## Output

Report findings grouped by severity (blocker / important / nit) with file paths,
the violated rule, and the local reference link that supports it. Distinguish
confirmed issues from optional suggestions.
