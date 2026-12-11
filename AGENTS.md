# AGENTS.md

This file is the entry point for AI agents working on this repository.

## Start here

1. Read the relevant frontend or backend instructions:
   - [Frontend](./front/AGENTS.md)
   - [Backend](./back/AGENTS.md)
2. Read the shared feature index: [docs/features/README.md](./docs/features/README.md).
3. Read every feature document directly affected by the requested change.
4. Inspect existing code and tests before choosing a pattern.
5. Implement and verify the smallest complete change.

## Repository boundaries

- `front/` is a Vue 3 + TypeScript + Vite application.
- `back/` is a NestJS + TypeScript application.
- `docs/features/` is the source of truth for product behavior.
- Keep backend contracts and frontend behavior synchronized.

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
