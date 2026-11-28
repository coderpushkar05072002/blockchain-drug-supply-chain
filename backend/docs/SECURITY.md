# PharmaTrace API security

## Authentication

- Passwords are hashed with bcrypt.
- Login returns the same error for an unknown email and a wrong password.
- A matching password on an inactive account returns 403.
- Login returns an access token only. There is no refresh token or server-side session row.
- Access tokens expire after the number of days in `SESSION_TOKEN_EXPIRATION`. The value is passed to JWT as seconds.
- `AuthGuard` verifies the token, then loads the user and rejects the request unless that account exists and `is_active` is true. The role used after that check is the role stored on the user row.

## Authorization

Platform administration is `users.role = super_admin` and is enforced by `@Roles(UserRoleEnum.SUPER_ADMIN)` on `/api/admin` controllers.

Organization actions use the membership row for `x-org-id`:

- Active membership is required.
- Team changes require membership role `org_admin`.
- An admin cannot change their own membership.
- The last active organization admin cannot be demoted or deactivated.
- Suspended organizations cannot manage members.
- Drug and batch creation require organization type `manufacturer`.
- Dispatch and custody transfer require `manufacturer` or `distributor`, current custody, and no in-transit shipment.
- Receive and mismatch reporting require `distributor` or `retailer` and the shipment's intended receiver.
- Dispatch and transfer receivers must be an approved distributor or retailer.
- Condition and storage updates require current custody and an approved organization.

These rules are enforced again in the services, not only in the guards.

## Request validation

Body, query, and route params go through the Zod pipes from `src/common/decorators/validator.decorator.ts`. The organization header is checked with Zod inside `OrgMemberGuard`. Database identifiers are UUIDs.

## Rate limits and transport

The default limit is 100 requests per minute. Authentication attempts are limited to 10 per minute. Public verification is limited to 30 per minute. Fastify is configured with `trustProxy` so the limit follows the client address behind a reverse proxy.

CORS allows the configured origins and credentialed requests. Production should keep `CORS_ALLOWED_ORIGINS` limited to the real web origins.

## Data exposure

User DTOs omit the password hash. Invitation tokens are returned only when the invitation is created. Public verification returns the product name, batch number, manufacturer name and type, dates, status, condition outcome, and journey stages by organization type. It does not return licenses, wallet addresses, or user names.
