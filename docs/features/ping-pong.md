# Ping/Pong

## Purpose

Verify that the Vue frontend can call the NestJS backend.

## Current behavior

1. The Home page mounts.
2. The frontend sends `GET http://localhost:3000/ping`.
3. The backend returns the plain-text value `pong`.
4. The frontend stores the response and renders it below "Home".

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

- Request: `front/src/pages/home/ui/Home.vue`
- The request runs from `onMounted`.
- The response is read with `response.text()`.
- The response is currently stored in a component ref.
- There is no loading state, error handling, timeout, or retry behavior.

## Backend implementation

- CORS and listen setup: `back/src/main.ts`
- Root module: `back/src/app.module.ts`
- Ping module: `back/src/ping/ping.module.ts`
- Controller: `back/src/ping/ping.controller.ts`
- Service: `back/src/ping/ping.service.ts`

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
