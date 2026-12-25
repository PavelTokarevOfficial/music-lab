# AGENTS.md

This file is the entry point for AI agents working on this repository.

## Start here

1. Read the relevant frontend or backend instructions:
   - [Frontend](./front/AGENTS.md)
   - [Backend](./back/AGENTS.md)
2. Load the matching skill(s) from [`.agents/skills/`](./.agents/skills/); see [Agent skills](#agent-skills).
3. Read the shared feature index: [docs/features/README.md](./docs/features/README.md).
4. Read every feature document directly affected by the requested change.
5. Consult the local official reference docs for Vue and FSD when relevant; see [Local reference documentation](#local-reference-documentation).
6. Inspect existing code and tests before choosing a pattern.
7. Implement and verify the smallest complete change.

## Repository boundaries

- `front/` is a Vue 3 + TypeScript + Vite application.
- `back/` is a NestJS + TypeScript application.
- `docs/features/` is the source of truth for product behavior.
- `docs/references/` holds read-only snapshots of official vendor documentation.
- Keep backend contracts and frontend behavior synchronized.

## Local reference documentation

Official upstream documentation is vendored locally for offline reading and for
agents to consult instead of relying on memory. Index, source commits, and
licenses: [docs/references/README.md](./docs/references/README.md).

- **Vue 3** — [`docs/references/vue/`](./docs/references/vue/README.md): start at
  [index.md](./docs/references/vue/index.md); essentials in
  `guide/essentials/`, component APIs in `guide/components/`, reference in
  `api/`, official rules in
  [style-guide/index.md](./docs/references/vue/style-guide/index.md).
- **Feature-Sliced Design (FSD 2.1)** —
  [`docs/references/fsd/`](./docs/references/fsd/README.md): start at
  [get-started/overview.mdx](./docs/references/fsd/get-started/overview.mdx);
  normative rules in
  [reference/layers.mdx](./docs/references/fsd/reference/layers.mdx),
  [reference/slices-segments.mdx](./docs/references/fsd/reference/slices-segments.mdx),
  and
  [reference/public-api.mdx](./docs/references/fsd/reference/public-api.mdx).
- These files are verbatim upstream snapshots: never edit, reformat, or extend
  them. Update them only by re-running the sync described in
  [docs/references/README.md](./docs/references/README.md).
- Local docs describe the frameworks, not this project. When they conflict with
  `docs/features/` or these `AGENTS.md` files, project documents win.
- FSD `.mdx` files keep Astro frontmatter/imports; read the prose and code
  blocks and ignore component markup and site-absolute links.

## Agent skills

All repository skills live in one place: `.agents/skills/<skill-id>/SKILL.md`.
This includes frontend skills and the official NestJS skills. Each project
skill points to relevant local documentation instead of duplicating it. Load
the matching skill with the `skill` tool before planning and implementing, then
follow its links. `.claude/skills` is a symlink to `.agents/skills` for agents
that read the Claude Code location; do not create separate copies in `front/`
or `back/`.

| Skill | Load when |
| --- | --- |
| [`vue-development`](./.agents/skills/vue-development/SKILL.md) | Any `front/` work or Vue 3 / TypeScript framework question; components, templates, routing, general Vue changes. |
| [`fsd-architecture`](./.agents/skills/fsd-architecture/SKILL.md) | Deciding where code belongs; adding or moving layers, slices, segments; imports, public APIs, cross-slice reuse. |
| [`component-design`](./.agents/skills/component-design/SKILL.md) | Designing or changing Vue components: props, emits, slots, `v-model`, composition, UI boundaries. |
| [`state-management`](./.agents/skills/state-management/SKILL.md) | Reactive state, computed/watchers, composables, or choosing where state and business logic live. |
| [`api-integration`](./.agents/skills/api-integration/SKILL.md) | API requests, DTOs, loading/error states, realtime/WebSocket integration, contract changes. |
| [`code-review`](./.agents/skills/code-review/SKILL.md) | Reviewing any diff or pull request, or self-reviewing before finishing. |
| [`nestjs`](./.agents/skills/nestjs/SKILL.md) | Any `back/` work or NestJS framework question; project setup, layout, module system, docs map. |
| [`nestjs-feature`](./.agents/skills/nestjs-feature/SKILL.md) | Adding or changing NestJS HTTP endpoints: modules, controllers, services, validation, status codes, error bodies, SSE. |
| [`nestjs-auth`](./.agents/skills/nestjs-auth/SKILL.md) | Authentication and authorization with `@nestjs/authentication` / `@nestjs/authorization`. |
| [`nestjs-data`](./.agents/skills/nestjs-data/SKILL.md) | Persistence with `@nestjs/drizzle` or `@nestjs/typeorm`: schemas, migrations, transactions. |
| [`nestjs-testing`](./.agents/skills/nestjs-testing/SKILL.md) | Writing, running, or fixing unit/e2e tests in a NestJS app. |
| [`nestjs-production`](./.agents/skills/nestjs-production/SKILL.md) | Production concerns: config, logging, Observe, health checks, rate limiting, OpenAPI, shutdown, deployment. |

Combine skills when a task spans concerns (for example `fsd-architecture` +
`component-design` for new UI, `api-integration` + `state-management` for a
data-driven screen, or `nestjs-feature` + `nestjs-testing` for a new endpoint).
Working order: load skill(s) → read linked local docs → inspect existing code →
read affected feature docs → implement and verify.

The `nestjs*` skills are installed from `@nestjs/skills`; update them in place
from `back/` with `npx @nestjs/skills add --dir ../.agents/skills` (see
[`back/AGENTS.md`](./back/AGENTS.md)); do not reinstall them into `back/`.

## Architecture defaults

- Frontend uses Vue 3 Composition API with `<script setup lang="ts">` and
  TypeScript. Do not add new Options API code.
- Use **shadcn-vue** and its CLI for frontend UI primitives instead of
  hand-rolling them. `front/components.json` targets `src/shared/ui`; from
  `front/` add missing components with `npx shadcn-vue@latest add <component>`
  (use `--yes` for non-interactive runs), then reuse them through their
  `index.ts` public API. Adapt generated files to project rules, including the
  no-shadows rule, before using them.
- Interface design uses no shadows: never add Tailwind `shadow-*`,
  `drop-shadow-*`, `text-shadow`, CSS `box-shadow`, or `filter: drop-shadow(...)`
  to UI elements. Use borders, rings, backgrounds, or color highlights for
  separation and active states instead.
- Follow Feature-Sliced Design 2.1 with pages-first decomposition: keep
  page-specific UI and logic in the page; extract to lower layers only when
  reuse actually appears.
- Do not create entities, slices, widgets, or abstractions speculatively; if
  existing code already solves the problem, reuse it.
- Separate UI, API, model, and business logic according to segment
  responsibility (`ui`, `api`, `model`, `lib`, `config`).
- Respect FSD import direction: a module imports only from strictly lower
  layers; slices on the same layer do not import each other; cross-slice
  imports go through the slice public API (`index.ts`, explicit named exports,
  no `export *` or deep imports). `@x` cross-imports are Entities-only and a
  last resort.
- Pages compose screens; do not turn them into a dumping ground for reusable
  logic or cross-page UI.
- Study the existing architecture and affected feature documents before
  implementing new functionality.

## Feature documentation contract

Every user-visible feature or API capability must have a feature document.
Use `docs/features/README.md` as the index.

Each feature document must contain:

- Purpose and scope.
- Current behavior.
- Frontend implementation, if applicable.
- Backend implementation, if applicable.
- API contract or UI contract.
- Main files.
- Validation or test strategy.
- Known limitations or explicit out-of-scope items.

When implementation changes:

- Update the relevant feature document in the same change.
- Update or add focused tests.
- Update both frontend and backend documentation when a contract changes.
- Do not leave index links, endpoints, routes, response formats, or status text stale.
- Do not invent behavior that is not implemented.

When adding a new feature:

1. Add `docs/features/<feature-name>.md`.
2. Add it to `docs/features/README.md`.
3. Link relevant implementation files and contracts.
4. Add focused tests.

Use these feature documents as the first context for planning and code review.
