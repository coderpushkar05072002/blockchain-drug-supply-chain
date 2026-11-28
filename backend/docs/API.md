# PharmaTrace HTTP API

Responses use one envelope:

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Operation Successful.",
  "data": {}
}
```

List data is `{ "items": [], "pagination": { "total": 0, "page": 1, "limit": 20, "hasNextPage": false, "hasPreviousPage": false } }`. A removed relation is `null` inside the item.

Send `Authorization: Bearer <accessToken>` except on public routes. Organization routes also send `x-org-id: <organization uuid>`.

## Auth

| Method | Path                           | Notes                                 |
| ------ | ------------------------------ | ------------------------------------- |
| POST   | `/api/auth/login`              | Public. `{ email, password }`         |
| GET    | `/api/auth/me`                 | Authenticated. User plus memberships  |
| POST   | `/api/auth/invitations/accept` | Public. `{ token, name?, password? }` |

Login returns an access token. Send `Authorization: Bearer <accessToken>` on later requests. The token contains `id` and `role`. Each protected request loads that user and rejects the call when the account is missing or inactive. There is no refresh or logout route. When the token expires, the client logs in again.

## Platform admin

All routes under `/api/admin` require `super_admin`.

| Method | Path                                                  |
| ------ | ----------------------------------------------------- |
| POST   | `/api/admin/organizations`                            |
| GET    | `/api/admin/organizations`                            |
| GET    | `/api/admin/organizations/:id`                        |
| PATCH  | `/api/admin/organizations/:id/status`                 |
| POST   | `/api/admin/organizations/:id/admins`                 |
| GET    | `/api/admin/users`                                    |
| GET    | `/api/admin/dashboard`                                |
| GET    | `/api/admin/audit`                                    |
| GET    | `/api/admin/batches` and `/api/admin/batches/:id`     |
| GET    | `/api/admin/shipments` and `/api/admin/shipments/:id` |
| GET    | `/api/admin/alerts`                                   |
| PATCH  | `/api/admin/alerts/:id`                               |
| GET    | `/api/admin/ledger`                                   |

Organization status is `pending`, `approved`, or `suspended`. Assigning an admin creates an invitation and returns the token once. User accounts use `isActive`. `GET /api/admin/users` accepts `isActive=true` or `isActive=false`.

## Organization

| Method                   | Path                                              | Rule                                       |
| ------------------------ | ------------------------------------------------- | ------------------------------------------ |
| GET, PATCH               | `/api/org/team` and `/api/org/team/:id`           | Org admin                                  |
| GET, POST                | `/api/org/invitations`                            | Org admin                                  |
| POST                     | `/api/org/invitations/:id/revoke`                 | Org admin                                  |
| GET, POST, PATCH, DELETE | `/api/org/drugs`                                  | Manufacturer. Writes require approval      |
| GET, POST                | `/api/org/batches`                                | Create is manufacturer only                |
| GET                      | `/api/org/batches/:id`                            | Visible custody and shipment partners      |
| POST                     | `/api/org/batches/:id/dispatch`                   | Manufacturer or distributor, full quantity |
| POST                     | `/api/org/batches/:id/transfer`                   | Manufacturer or distributor                |
| GET                      | `/api/org/shipments` and `/api/org/shipments/:id` |                                            |
| POST                     | `/api/org/shipments/:id/receive`                  | Intended distributor or retailer           |
| POST                     | `/api/org/shipments/:id/mismatch`                 | Intended receiver, quantity differs        |
| POST                     | `/api/org/shipments/:id/cancel`                   | Sender, while in transit                   |
| GET, POST                | `/api/org/conditions`                             | Custodian. `POST /breach` forces unsafe    |
| GET, PUT                 | `/api/org/storage`                                | Custodian                                  |
| GET                      | `/api/org/inventory`                              | Stock currently owned, grouped by SKU      |
| GET, PATCH               | `/api/org/alerts`                                 | Alerts for this organization               |
| GET                      | `/api/org/audit`                                  |                                            |
| GET                      | `/api/org/scan?identifier=`                       | Batch number or QR identifier              |
| GET                      | `/api/org/dashboard`                              |                                            |
| GET                      | `/api/org/ledger`                                 | Stored chain rows only                     |

Low stock alerts are opened when a batch quantity is 10 or below.

## Public

| Method | Path                             |
| ------ | -------------------------------- |
| GET    | `/api/public/health`             |
| GET    | `/api/public/verify/:identifier` |

Verification looks up a batch number or QR identifier. The payload includes a disclaimer that a matching record does not prove the physical pack is genuine.

## Local database

```bash
npm run db:generate
npm run db:deploy
```

`db:deploy` applies `src/db/migrations`. Set `DATA_SEED=true` with `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` to create the platform admin on startup when no `super_admin` user exists.

## Permissions

| Caller                           | Can do                                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| No token                         | `POST /api/auth/login`, `POST /api/auth/invitations/accept`, `GET /api/public/*`, `GET /` |
| `super_admin`                    | `/api/admin/*`                                                                            |
| Active org member                | `/api/org/*` for the organization in `x-org-id`                                           |
| Org admin                        | Team and invitation changes                                                               |
| Manufacturer                     | Drug and batch creation                                                                   |
| Manufacturer or distributor      | Dispatch and custody transfer, when they hold the batch                                   |
| Intended distributor or retailer | Receive and mismatch reporting                                                            |

An organization admin invitation uses membership role `org_admin`. That route cannot create a `super_admin`.

## Validation

Body, query, and route params are parsed with Zod. A failure returns HTTP 422. The message is the first issue plus the location, for example `in [body]`, `in [query]`, or `in [param]`. `x-org-id` must be a UUID.

## Error responses

Errors use the same envelope with `success: false` and no `data` field:

```json
{
  "success": false,
  "statusCode": 401,
  "message": "Access Denied: Expired or invalid token"
}
```

| Status | When                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------ |
| 401    | Missing or invalid access token, unknown email, or wrong password                                            |
| 403    | Inactive account, wrong platform role, missing membership, or an action the organization type cannot perform |
| 404    | Record does not exist, or it exists but is outside the caller's organization                                 |
| 409    | Unique value already used, a business rule conflict, or a record that is still referenced                    |
| 422    | Request validation failed, or an invitation expired                                                          |
| 429    | Rate limit exceeded                                                                                          |
| 500    | Unexpected failure, including an unmapped database error                                                     |

Prisma `P2002` returns 409 (`<field> is already in use.`). `P2025` returns 404 (`Record not found.`). `P2003` returns 409 (`This record is still referenced and cannot be removed.`).

## Examples

Login:

```http
POST /api/auth/login
Content-Type: application/json

{ "email": "admin@pharma-trace.local", "password": "change-me" }
```

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Login successful.",
  "data": {
    "accessToken": "<jwt>",
    "expiresIn": 604800,
    "user": {
      "id": "11111111-1111-4111-8111-111111111111",
      "email": "admin@pharma-trace.local",
      "name": "Super Admin",
      "role": "super_admin",
      "isActive": true
    }
  }
}
```

`expiresIn` is seconds. A `SESSION_TOKEN_EXPIRATION` of `7` produces `604800`.

Create a product. The caller is an approved manufacturer and a member of the organization:

```http
POST /api/org/drugs
Authorization: Bearer <accessToken>
x-org-id: 22222222-2222-4222-8222-222222222222
Content-Type: application/json

{
  "skuCode": "SKU-001",
  "name": "Sample Tablet",
  "tempMin": 2,
  "tempMax": 8,
  "humidityMin": 30,
  "humidityMax": 60
}
```

```json
{
  "success": true,
  "statusCode": 201,
  "message": "Drug created.",
  "data": {
    "drug": {
      "id": "33333333-3333-4333-8333-333333333333",
      "skuCode": "SKU-001",
      "name": "Sample Tablet",
      "ownerOrgId": "22222222-2222-4222-8222-222222222222",
      "tempMin": 2,
      "tempMax": 8,
      "humidityMin": 30,
      "humidityMax": 60
    }
  }
}
```

Public verification:

```http
GET /api/public/verify/BATCH-001
```

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Operation Successful.",
  "data": {
    "verification": {
      "productName": "Sample Tablet",
      "batchNo": "BATCH-001",
      "manufacturer": { "name": "Maker Labs", "type": "manufacturer" },
      "status": "approved",
      "conditionStatus": "safe",
      "journey": [{ "type": "manufacturer" }],
      "disclaimer": "Matching a record does not prove the physical pack is genuine."
    }
  }
}
```

The public payload does not include license numbers, wallet addresses, or user names.

Receive a shipment. `receivedQuantity` must match the shipped quantity:

```http
POST /api/org/shipments/<shipmentId>/receive
Authorization: Bearer <accessToken>
x-org-id: <receiver organization uuid>
Content-Type: application/json

{ "receivedQuantity": 25, "temperature": 4, "humidity": 40 }
```

A validation failure:

```json
{
  "success": false,
  "statusCode": 422,
  "message": "✖ Please provide a valid email address → at email in [body]"
}
```

A member of another organization calling `GET /api/org/drugs/<id>` with their own `x-org-id` receives 404. Sending another organization's id in `x-org-id` receives 403.
