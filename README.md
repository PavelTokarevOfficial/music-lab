# music-lab

Music Lab is a small full-stack TypeScript application with a Vue 3 frontend
and a NestJS backend.

## Repository layout

- `front/` - Vue 3, Vite, and TypeScript client.
- `back/` - NestJS API.
- `docs/features/` - feature specifications shared by frontend and backend.
- `AGENTS.md` - entry point for AI agents working in this repository.

## Local development

```bash
# Terminal 1
cd back
npm install
npm run start:dev

# Terminal 2
cd front
npm install
npm run dev
```

The frontend runs with Vite and calls the API at `http://localhost:3000`.

## Documentation

- [AI agent instructions](./AGENTS.md)
- [Feature index](./docs/features/README.md)
- [Frontend documentation](./front/AGENTS.md)
- [Backend documentation](./back/AGENTS.md)