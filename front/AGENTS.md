# Frontend AGENTS.md

## Stack

- Vue 3 with `<script setup>` and Composition API
- TypeScript
- Vite
- Vue Router
- Tailwind CSS
- shadcn-vue (Reka UI primitives, configured in `components.json`)

## Commands

Run commands from `front/`:

```bash
npm run dev
npm run build
npm run format
npm run preview
```

Use `npm run build` as the default verification command for frontend changes.

## Architecture

The source follows Feature-Sliced Design 2.1:

- `src/app/` - app creation, routes, root UI, and global styles
- `src/pages/` - route-level pages with slice-local `ui`, `model`, and `api`
  segments
- `src/entities/` - reusable domain entities with dumb presentational `ui`
  components and entity-level `model` helpers (for example `track`, `artist`)
- `src/features/` - user interactions reused across pages (for example
  `music-search`)
- `src/widgets/` - reusable page sections (for example `header`)
- `src/shared/` - shared HTTP client and endpoints (`api`), UI primitives
  (`ui`), and helpers (`lib`)
- `src/main.ts` - application entry point

Pages stay compositional: `pages/<slice>/ui` only connects components, passes
props/emits, and positions them; page logic lives in `model`, and slice-specific
requests in `api`. Presentational components in `entities`, `shared/ui`, and
feature `ui` receive data, loading/error state, and callbacks via props and
emits instead of fetching data or rendering page-level async states outside
themselves. Reuse across pages moves into `features`, `entities`, or `shared`;
do not create empty or speculative slices. Prefer existing public barrels for
imports across slices. Keep route definitions in `src/app/routes/index.ts`.

## Implementation rules

- Type all component props, emits, refs, and service contracts.
- Use shadcn-vue and its CLI for UI primitives. `components.json` maps
  components to `src/shared/ui`; run `npx shadcn-vue@latest add <component>`
  (or with `--yes`) from `front/` to add missing primitives, then import them
  through `@/shared/ui/<component>`. Do not hand-roll a primitive when
  shadcn-vue already provides one; adapt generated components to project rules
  such as the no-shadows rule.
- Prefer existing components and utility styles before introducing new abstractions.
- Use lazy route imports for pages unless there is a documented reason not to.
- Use environment-based API configuration instead of new hard-coded hosts when
  API integration grows.
- Add loading and error states for asynchronous user-facing operations; render
  error/loading state inside the component that owns the related data display.
- Keep business behavior in composables/services or page/feature/entity `model`
  modules rather than expanding page views or presentational components.
- Do not use shadows in the interface: no Tailwind `shadow-*`,
  `drop-shadow-*`, `text-shadow`, CSS `box-shadow`, or `filter: drop-shadow(...)`.
  Use borders, rings, background tints, or color highlights instead.

## Reference documentation and skills

Local official documentation is vendored read-only under `../docs/references/`:

- Vue 3: [../docs/references/vue/README.md](../docs/references/vue/README.md)
- Feature-Sliced Design 2.1:
  [../docs/references/fsd/README.md](../docs/references/fsd/README.md)

Consult the relevant sections before implementing or reviewing frontend code.
Never edit files inside `docs/references/`.

Skills are centralized in the repository root at `../.agents/skills/`. For
frontend tasks load the matching skill(s): `vue-development`,
`fsd-architecture`, `component-design`, `state-management`,
`api-integration`, or `code-review`. See
[../AGENTS.md](../AGENTS.md#agent-skills) for the full routing table, including
the NestJS skills used for `../back/`.

## Documentation requirement

Before and after changing a frontend feature:

1. Read the corresponding document under `docs/features/`.
2. Update routes, UI behavior, API usage, implementation files, and limitations.
3. Update `docs/features/README.md` if feature status or names change.
4. Keep [../docs/features/README.md](../docs/features/README.md) synchronized.

Feature documentation is implementation source-of-truth; do not describe
behavior that is not present in the code.
