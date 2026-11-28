# PharmaTrace developer flow

This is the path the API actually runs today. Two later pieces are designed and not connected: invitation email, and blockchain writes.

Route details, request bodies, and error codes are in [API.md](./API.md).

## What is running

The API stores organizations, users, products, batches, shipments, conditions, storage, alerts, and audit rows in PostgreSQL. Login returns a JWT access token. `AuthGuard` loads the user on every protected request and rejects an inactive account. Organization routes also require `x-org-id` and an active membership in that organization.

There is no refresh token. When the access token expires, the user logs in again.

## 1. Platform admin

Set `DATA_SEED=true` with `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD`. On startup, if no `super_admin` exists, the API creates one.

That user calls `POST /api/auth/login` and receives `accessToken`. Later platform calls send `Authorization: Bearer <accessToken>`. Only `users.role = super_admin` can call `/api/admin`.

## 2. Organization and its first admin

1. `POST /api/admin/organizations` creates the organization. Status starts as `pending`. Optional `walletAddress` is stored for later chain use and is not used to sign anything.
2. `PATCH /api/admin/organizations/:id/status` with `{ "status": "approved" }` allows supply-chain writes. `suspended` blocks member management and those writes.
3. `POST /api/admin/organizations/:id/admins` with `{ "email" }` invites an organization admin. The membership role is always `org_admin`. This route cannot create a `super_admin`.

The invitation response includes the plain token once:

```json
{
  "data": {
    "invitation": {
      "email": "maker@pharma.test",
      "role": "org_admin",
      "token": "<plain token>",
      "status": "pending",
      "expiresAt": "<7 days from creation>"
    }
  }
}
```

The database stores only the SHA-256 hash of that token. List and revoke responses do not include the plain token.

No email is sent. The caller of this API has to copy `token` and give it to the invited person.

## 3. Accepting an invitation

The invited person calls public `POST /api/auth/invitations/accept`:

```json
{
  "token": "<plain token>",
  "name": "Maker Admin",
  "password": "Password@123"
}
```

What the API does:

1. Hash the token and load the invitation.
2. Reject a missing, revoked, already accepted, or expired invitation. A pending invitation past `expiresAt` is marked `expired`.
3. If this email has no account yet, the invite already created an inactive user with a random password. Accept then requires `name` and `password`, sets the real password, and sets `isActive` to true.
4. If the account is already active, name and password are not required. The existing user is attached to the organization.
5. Upsert an active membership with the invited role and mark the invitation `accepted`.

The person then logs in with that email and password and sends `x-org-id` on organization routes.

An organization admin invites more people with `POST /api/org/invitations` and `{ "email", "role" }`. `role` is `org_admin` or `org_staff`. The same token is returned once in the response, with the same accept call. `POST /api/org/invitations/:id/revoke` cancels a pending invitation. The last active organization admin cannot be demoted or deactivated, and an admin cannot change their own membership.

## 4. Product and batch

After the manufacturer organization is `approved` and the caller is an active member:

1. `POST /api/org/drugs` creates the product, including temperature and humidity limits. Only a manufacturer can do this.
2. `POST /api/org/batches` creates a batch for that product: batch number, dates, and quantity. The manufacturer organization is the current owner.
3. `POST /api/org/batches/:id/dispatch` sends the full quantity to an approved distributor or retailer. The body includes the destination organization, vehicle, and driver. Optional temperature and humidity are stored as a condition reading. A second shipment cannot be opened while one is `in_transit`.
4. The intended distributor or retailer calls `POST /api/org/shipments/:id/receive` with `receivedQuantity`. The quantity must match. Ownership moves to the receiver. A retailer receive marks the batch `completed`.
5. If the count differs, the intended receiver calls `POST /api/org/shipments/:id/mismatch` instead of receive. That opens a mismatch alert and does not move ownership.
6. The sender can `POST /api/org/shipments/:id/cancel` while the shipment is still `in_transit`.
7. `POST /api/org/batches/:id/transfer` moves custody to another approved distributor or retailer without a shipment, and only when nothing is in transit. Manufacturer or distributor only.

The current custodian can record conditions (`POST /api/org/conditions`) and storage (`PUT /api/org/storage`). A reading outside the product limits, or `POST /api/org/conditions/breach`, is `unsafe` and opens a high-severity alert for the owner. A batch quantity of 10 or below opens a low-stock alert.

`GET /api/public/verify/:identifier` looks up a batch number or QR identifier. It returns the product name, batch number, manufacturer name and type, dates, status, latest condition outcome, and journey stages. It does not return licenses, wallet addresses, or user names. A matching record does not prove the physical pack is genuine.

Audit rows are written for these actions. `GET /api/org/audit` and `GET /api/admin/audit` read them.

## Blockchain

Chain submission is not implemented. Nothing in this API talks to a network, holds a signer, or listens for events.

The off-chain model follows the contract in `client/__docs/contract/DrugSupplyChain.sol`. That contract is the ABI the API was designed against. Wiring it up waits until that contract is deployed and the API is given the network, contract address, and a way to sign.

| Contract function       | Off-chain action already stored        |
| ----------------------- | -------------------------------------- |
| `assignRole`            | Organization type and `walletAddress`  |
| `createBatch`           | `POST /api/org/batches`                |
| `dispatchShipment`      | `POST /api/org/batches/:id/dispatch`   |
| `receiveShipment`       | `POST /api/org/shipments/:id/receive`  |
| `transferOwnership`     | `POST /api/org/batches/:id/transfer`   |
| `verifyCondition`       | `POST /api/org/conditions`             |
| `reportConditionBreach` | `POST /api/org/conditions/breach`      |
| `reportMismatch`        | `POST /api/org/shipments/:id/mismatch` |
| `updateStorage`         | `PUT /api/org/storage`                 |
| `verifyCustomer`        | `GET /api/public/verify/:identifier`   |

Batches, shipments, condition results, mismatches, and storage rows already have nullable transaction-hash columns. `blockchain_transactions` can store `pending`, `confirmed`, or `failed` plus `txHash`. `GET /api/admin/ledger` and `GET /api/org/ledger` only read rows already in that table. They stay empty until a chain client writes them.

## Invitation email

No SMTP provider is configured. There is no mail client, no provider API key, and no invitation URL in the environment.

Email is needed so the invited person receives the token without someone pasting it out of the API response. The message would contain a link. Opening it lets them set their name and password and join the organization. The accept API already does that join: `POST /api/auth/invitations/accept`.

Until email exists, `POST /api/admin/organizations/:id/admins` and `POST /api/org/invitations` are the only delivery. The plain token is in that JSON body and is not stored.

When email is added, the provider can be either of these:

- Resend or ZeptoMail, using that provider's HTTP API.
- A raw SMTP transporter, so any SMTP host can be used by changing host, port, and credentials.

The send belongs in invitation creation, after the token exists and before the response returns. The message should carry a link with the plain token, aimed at the client page that posts name, password, and token to the accept route. The link should not be written to the audit log or the database. The stored value stays the hash.
