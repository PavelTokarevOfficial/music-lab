# Ping/Pong

## Purpose

Verify that the Vue frontend can call the NestJS backend.

## Current behavior

1. The frontend and backend are started.
2. A caller sends `GET /ping` using `VITE_API_URL`, or `http://localhost:3000/ping` for local backend access.
3. Docker routes the `/api/ping` frontend request through Nginx to the backend.
4. The backend returns the plain-text value `pong`.
5. The frontend stores the response and renders it below "Home".

## API contract

### `GET /ping`

Response status: `200 OK`

Response type: plain text

Response body:

```text
pong
```

CORS is enabled by the backend application.

## Frontend implementation

- The Home page no longer calls `/ping`; the endpoint remains available for connectivity checks.

## Backend implementation

- CORS and listen setup: `back/src/main.ts`
- Root module: `back/src/app.module.ts`
- Ping module: `back/src/modules/ping/ping.module.ts`
- Controller: `back/src/modules/ping/ping.controller.ts`
- Service: `back/src/modules/ping/ping.service.ts`
- Infrastructure module: `back/src/infrastructure/infrastructure.module.ts`
- Prisma module: `back/src/infrastructure/prisma/prisma.module.ts`
- Prisma service: `back/src/infrastructure/prisma/prisma.service.ts`

The backend listens on `PORT` or port `3000` by default.

## Validation

Backend:

```bash
cd back
npm run test
npm run test:e2e
npm run build
```

Frontend:

```bash
cd front
npm run build
```

Manual:

1. Start the backend on port `3000`.
2. Start the frontend.
3. Open `/`.
4. Confirm that `pong` appears below "Home".

## Change rules

- Update this document if the URL, HTTP method, status, content type, body, or
  frontend display changes.
- If a centralized API client or environment-based API URL is introduced,
  update the frontend implementation section and the API contract documentation.
