# Vue 3 documentation (local snapshot)

Official Vue 3 documentation, copied verbatim from the upstream repository.

| Field | Value |
| --- | --- |
| Source | <https://github.com/vuejs/docs> |
| Snapshot commit | `f66b5825d64a722ea6abc6eaae9974aa09c0c109` |
| Retrieved | 2026-12-22 |
| License | CC BY 4.0, except images |
| Copyright | © 2019-present, Yuxi (Evan) You and Vue documentation contributors |

The full license text is in [`LICENSE`](./LICENSE). Images are not part of this
snapshot and keep the rights of their respective authors.

## Contents

| Path | Topic |
| --- | --- |
| [`index.md`](./index.md) | Documentation entry page |
| [`guide/introduction.md`](./guide/introduction.md) | What Vue is and why |
| [`guide/quick-start.md`](./guide/quick-start.md) | Getting started |
| [`guide/essentials/`](./guide/essentials/) | Reactivity, templates, components, events, forms, lifecycle, watchers |
| [`guide/components/`](./guide/components/) | Props, events, slots, `v-model`, attributes, async components, provide/inject |
| [`guide/reusability/composables.md`](./guide/reusability/composables.md) | Reusing stateful logic with composables |
| [`guide/scaling-up/`](./guide/scaling-up/) | SFCs, routing, state management, SSR, testing, tooling |
| [`guide/typescript/`](./guide/typescript/) | TypeScript with Composition API and Options API |
| [`guide/best-practices/`](./guide/best-practices/) | Performance, security, accessibility, deployment |
| [`guide/extras/`](./guide/extras/) | Composition API FAQ, reactivity in depth, rendering, render functions |
| [`api/`](./api/) | API reference (`sfc-script-setup`, reactivity, lifecycle, component instance, …) |
| [`style-guide/`](./style-guide/) | Official style guide, rules by priority |
| [`tutorial/`](./tutorial/) | Step-by-step tutorial |
| [`examples/`](./examples/) | Examples index |
| [`glossary/`](./glossary/) | Glossary |
| [`error-reference/`](./error-reference/) | Production error reference |
| [`about/`](./about/) | Project, community, releases, privacy |

## What is excluded

Upstream site infrastructure (`package.json`, lockfiles, Vite/Vitepress config,
deployment config, CI, scripts), translations, images, and marketing pages
(`partners/`, `sponsor/`).

## Notes

- The pages are Markdown sources for the upstream docs site. Some code blocks
  use Vue's docs-specific syntax (for example `<<< @/...` snippets) and some
  links are site-absolute (`/guide/...`); use them as pointers, not as local
  links.
- Vue's documentation describes the framework, not this project. Project rules
  are in [`../../../AGENTS.md`](../../../AGENTS.md) and
  [`../../../front/AGENTS.md`](../../../front/AGENTS.md).
