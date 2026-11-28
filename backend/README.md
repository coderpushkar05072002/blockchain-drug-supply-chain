# PharmaTrace API

NestJS and Fastify service for organizations, users, batches, shipments, and public batch verification. PostgreSQL is accessed through Prisma. Redis stores rate-limit counters outside test mode.

## Prerequisites

- Node.js 22 or newer
- PostgreSQL
- Redis
- Docker, only when running the end-to-end tests

## Setup

From `backend`:

```bash
npm install
copy .env.example .env
```

On macOS or Linux, use `cp .env.example .env`.

Edit `.env` before starting the server. `SUPER_SECRET_KEY` must be 64 characters. `POSTGRESQL_URI` and `REDIS_URI` must point at running services. Set `DATA_SEED=true` to create the platform admin from `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` on startup when no `super_admin` user exists.

Apply the schema and start the API:

```bash
npm run db:generate
npm run db:deploy
npm run dev
```

`db:deploy` applies the SQL files in `src/db/migrations`. The server listens on `PORT` (default `3000`). `GET /` returns `{ "data": { "healthy": true } }` inside the standard response envelope.

## Tests

```bash
npm test
npm run test:e2e
```

Unit tests mock the database and do not need PostgreSQL. End-to-end tests start PostgreSQL 16 with Testcontainers, so Docker must be running. The suite skips itself when `docker info` fails.

## Authentication

`POST /api/auth/login` returns an access token. Send it as `Authorization: Bearer <accessToken>`. The guard loads the user on every protected request and rejects inactive accounts. Organization routes also require `x-org-id`.

Route details, permissions, validation, and error responses are in `__ign_/docs/API.md`.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start with file watching |
| `npm run build` then `npm run start:prod` | Production build |
| `npm test` | Unit tests |
| `npm run test:e2e` | API tests against Testcontainers PostgreSQL |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:migrate` | Create a development migration |
| `npm run db:deploy` | Apply existing migrations |
