# Frontend AGENTS.md

## Stack

- Vue 3 with `<script setup>` and Composition API
- TypeScript
- Vite
- Vue Router
- Tailwind CSS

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

The source uses a Feature-Sliced-style split:

- `src/app/` - app creation, providers, root UI, and global styles
- `src/pages/` - route-level pages
- `src/widgets/` - reusable page sections
- `src/main.ts` - application entry point

Prefer existing public barrels for imports across slices. Keep route definitions
in `src/app/providers/router/index.ts`.

## Implementation rules

- Type all component props, emits, refs, and service contracts.
- Prefer existing components and utility styles before introducing new abstractions.
- Use lazy route imports for pages unless there is a documented reason not to.
- Use environment-based API configuration instead of new hard-coded hosts when
  API integration grows.
- Add loading and error states for asynchronous user-facing operations.
- Keep business behavior in composables/services or scoped feature modules rather
  than expanding monolithic page components.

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
