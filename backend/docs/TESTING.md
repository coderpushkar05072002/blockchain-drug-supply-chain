# PharmaTrace API testing

Unit tests mock Prisma with `vitest-mock-extended`. They cover login, inactive accounts, invitations, organization administration, the platform dashboard, public verification, drug writes, condition readings, dispatch and receive rules, team lockout rules, organization guards, and null DTO relations.

```bash
npm test
```

`test/setup-env.ts` loads `.env` when it exists and fills any missing variables so the modules can import configuration. Unit tests do not open PostgreSQL.

End-to-end tests start PostgreSQL 16 with Testcontainers, apply the Prisma migrations, and exercise login, organization approval, invitation acceptance, drug and batch creation, dispatch, shipment receive, public verification, invalid tokens, cross-organization access, and rejection of an organization user calling `/api/admin`.

```bash
npm run test:e2e
```

Docker must be running. The file skips the suite when `docker info` fails. End-to-end mode sets `NODE_ENV=test`, which keeps rate limiting in memory.

The throttler Redis script is not covered by the unit suite because those tests do not connect to Redis.
