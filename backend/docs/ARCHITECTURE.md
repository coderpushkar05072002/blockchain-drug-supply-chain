# PharmaTrace API architecture

The API is a NestJS service on Fastify. PostgreSQL is accessed through Prisma. Authentication is a JWT access token. `AuthGuard` loads the user from the database on every protected request. Organization permissions are checked from the database on every organization request.

## Route groups

| Prefix        | Who can call it                                                                   |
| ------------- | --------------------------------------------------------------------------------- |
| `/api/auth`   | Login and invitation acceptance are public. Profile requires a token.             |
| `/api/admin`  | Platform role `super_admin` only.                                                 |
| `/api/org`    | An active user with an active membership in the organization named by `x-org-id`. |
| `/api/public` | No token. Batch verification and health.                                          |

`super_admin` routes are mounted only under `/api/admin`. Organization controllers are not registered there, so an organization token cannot hit a platform route by using the wrong prefix.

## Token

The access token contains only `id` and `role`. `AuthGuard` loads the user and rejects the request unless `users.is_active` is true. The role used for `/api/admin` is the role stored on the user row, not a stale value from an old token.

Organization routes do not trust the token for membership. `OrgMemberGuard` reads `x-org-id`, loads the organization, and requires `memberships.is_active = true`. `OrgTypeGuard` and `OrgStatusGuard` then apply the route metadata. Supply-chain writes additionally require `organizations.status = approved`.

## Data

The Prisma schema is `src/db/schema.prisma`. Migrations are in `src/db/migrations`.

Deleted optional relations use `ON DELETE SET NULL`. DTO mappers return `null` for a missing user, organization, drug, or owner so the client can show a placeholder. Passwords are never copied into a DTO.

Prisma's generated `Where` and `Update` input types replace the old Mongoose `QueryFilter` and `UpdateFilter` helpers. The files in `src/db/filter` only record that decision.

## Rate limiting

`@nestjs/throttler` allows 100 requests per minute per IP by default, 10 per minute on login and invitation acceptance, and 30 per minute on public verification. Outside `NODE_ENV=test`, counters are stored in Redis through `RedisThrottlerStorage` and the `REDIS_URI` setting. The published Nest Redis storage package does not support Nest 12, so this project implements the throttler storage interface with `ioredis`.

Tests use the in-memory throttler so they do not require Redis.

## Blockchain

The `blockchain_transactions` table and the ledger read endpoints exist for later chain integration. This API does not submit transactions to a network.
