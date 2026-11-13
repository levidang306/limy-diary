# Limy – API Specification (v1, draft)

Base URL: `https://api.limy.app/v1` · JSON · UTF-8 · Contracts defined as Zod schemas in `@limy/contracts` (source of truth; OpenAPI generated at `/v1/docs` in non-production).

## Conventions

- Auth: `Authorization: Bearer <accessToken>` (JWT, 15 min, `aud=limy-app`). Admin API uses `aud=limy-admin` and is mounted at `/v1/admin/*`; user tokens are rejected there and vice-versa.
- Refresh: native clients send the refresh token in the body; web gets an `HttpOnly; Secure; SameSite=Strict` cookie (`limy_rt`, path `/v1/auth`) and must send the `X-Limy-Client` header on cookie-authenticated calls (forces a CORS preflight — CSRF defence).
- Every request is checked against its session row, so sign-out, device revocation and suspension take effect immediately.
- Emailed links carry their single-use token in the URL fragment (`/reset-password#token=…`), never in a query string.
- Binary fields (sealed ciphertext blobs — nonce included, wrapped keys, salts) are **base64url** strings without padding.
- Pagination: `?limit=30&cursor=<opaque>` → `{ items, nextCursor }`.
- Errors: `{ "error": { "code": "ENTRY_NOT_FOUND", "message": "…", "requestId": "…" } }`. Unauthorized access to another user's resource returns **404**, not 403 (no existence oracle).
- Idempotency: `Idempotency-Key` header accepted on POST create endpoints (stored 24 h) so retries on flaky mobile networks don't duplicate entries.
- Optimistic concurrency: updates send `revision`; mismatch → `409 REVISION_CONFLICT`.
- Rate limits returned via `RateLimit-*` headers; `429` on breach.

## Auth (implemented in M1)

| Method | Path                        | Body / Notes                                                                                                                       |
| ------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/auth/signup`              | `{email, password, displayName, device}` → 201 `AuthResponse`; sends verification email; 409 `EMAIL_TAKEN`; 5/10 min/IP            |
| POST   | `/auth/login`               | `{email, password, device}` → `AuthResponse`; same 401 for unknown email and wrong password; 10/min/IP + 5 failures/15 min/account |
| POST   | `/auth/google`              | `{idToken, device}` → login, link or signup (see SECURITY.md §2); 404 when `GOOGLE_CLIENT_IDS` is empty                            |
| POST   | `/auth/refresh`             | `{refreshToken?}` or cookie → rotates the token; replaying an old token after 30 s revokes the session                             |
| POST   | `/auth/logout`              | `{refreshToken?}` or cookie → 204; public so it works with an expired access token                                                 |
| POST   | `/auth/verify-email`        | `{token}` → 204; single use                                                                                                        |
| POST   | `/auth/resend-verification` | auth → 202; 3/hour                                                                                                                 |
| POST   | `/auth/password/forgot`     | `{email}` → always 202 (no account enumeration)                                                                                    |
| POST   | `/auth/password/reset`      | `{token, newPassword}` → 204; verifies the email and revokes every session                                                         |
| POST   | `/auth/password/change`     | auth, `{currentPassword, newPassword}` → 204; revokes every _other_ session                                                        |
| GET    | `/auth/sessions`            | auth → `{items: [{id, platform, deviceName, createdAt, lastUsedAt, current}]}`                                                     |
| DELETE | `/auth/sessions/:id`        | auth → 204; 404 for sessions that aren't yours                                                                                     |

`AuthResponse` = `{accessToken, expiresIn, refreshToken? (native only), user}`. New passwords found in known breaches return 422 `PASSWORD_BREACHED`.

## Me / Profile

| GET    | `/me`                  | ✅ M1: profile (`couple summary` and `keysInitialized` arrive with M2/M5) |
| ------ | ---------------------- | ------------------------------------------------------------------------- |
| PATCH  | `/me`                  | ✅ M1: `{displayName?, locale?: en\|vi, timezone?}`                       |
| POST   | `/me/avatar`           | M4 (needs object storage): presigned upload, server re-encodes to 256 px  |
| DELETE | `/me`                  | M10: starts 30-day deletion (requires recent login)                       |
| POST   | `/me/push-devices`     | `{expoToken, platform}`                                                   |
| DELETE | `/me/push-devices/:id` | –                                                                         |

## Keys (implemented in M2 — E2EE blobs; the server never interprets them)

| Method | Path               | Body / Notes                                                                                                                                                      |
| ------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/keys`            | own blobs `{suite, umkVersion, kdf{salt,opsLimit,memLimit}, umkWrappedByPass, umkWrappedByRecovery, publicKey, privateKeyWrapped, updatedAt}`; 404 `KEYS_NOT_SET` |
| PUT    | `/keys`            | first setup only (409 `KEYS_EXIST`, never overwrites); body = the above + `umkVerifier`; 10/h                                                                     |
| PATCH  | `/keys/passphrase` | `{umkVerifier, kdf, umkWrappedByPass}`; 403 `INVALID_KEY_PROOF` without a valid verifier                                                                          |
| PATCH  | `/keys/recovery`   | `{umkVerifier, umkWrappedByRecovery}`                                                                                                                             |
| DELETE | `/keys`            | `{confirm: "RESET MY DIARY"}`; requires a sign-in on this session within 10 min (403 `REAUTH_REQUIRED`); 3/h                                                      |
| POST   | `/keys/rotate`     | later: UMK rotation (batch re-wrap via `/entries/rewrap`)                                                                                                         |

The **UMK verifier** is BLAKE2b-keyed(UMK, "limy:kdf:umk-verifier:v1"). The server stores only its SHA-256, so a stolen login session (without the UMK) cannot replace the user's key wraps. Blob sizes are validated exactly (wrapped key = 73 bytes, public key/verifier = 32, salt = 16). `GET /me` now includes `keysInitialized`.

## Couple space

| POST   | `/couples`                     | `{wrappedCsk, profileCipher}` → creates space with caller as OWNER (fails if caller already in a space)                               |
| ------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/couples/current`             | space, members (id, displayName, avatar, joinedAt), own `wrappedCsk`, `profileCipher`                                                 |
| PATCH  | `/couples/current/profile`     | `{profileCipher, cskVersion}`                                                                                                         |
| POST   | `/couples/current/invites`     | `{lookupId, kdfSalt, wrappedCsk}` → `{inviteId, expiresAt}`                                                                           |
| DELETE | `/couples/current/invites/:id` | revoke                                                                                                                                |
| GET    | `/invites/:lookupId`           | public-ish (auth required): inviter name/avatar, expiry, `kdfSalt`, `wrappedCsk` (lookups rate-limited; 5 failed accepts lock invite) |
| POST   | `/invites/:lookupId/accept`    | `{wrappedCsk (re-wrapped by own UMK)}`                                                                                                |
| POST   | `/invites/:lookupId/decline`   | –                                                                                                                                     |
| POST   | `/couples/current/leave`       | `{confirm: "LEAVE"}`                                                                                                                  |
| POST   | `/couples/current/rotate-key`  | `{newCskVersion, memberWrappedCsk, rewraps:[{entryId, wrappedDek}]}` (paged)                                                          |

## Entries

| GET | `/entries` | `?scope=personal|shared|all&status=draft|published&from&to&cursor&limit` → metadata + ciphertext + media refs |
|---|---|---|
| GET | `/entries/:id` | single entry incl. comments & reactions |
| POST | `/entries` | `{scope, coupleSpaceId?, status, occurredOn, ciphertext, wrappedDek, wrapKeyVersion, mediaIds[]}` |
| PATCH | `/entries/:id` | same fields + `revision` (author only) |
| DELETE | `/entries/:id` | soft delete (author only) |
| POST | `/entries/:id/share` | `{coupleSpaceId, wrappedDek, wrapKeyVersion}` personal → shared (author only, explicit) |
| POST | `/entries/:id/unshare` | `{wrappedDek, wrapKeyVersion}` shared → personal (author only) |
| POST | `/entries/rewrap` | batch `[{id, wrappedDek, wrapKeyVersion}]` for key rotation |
| GET | `/timeline/summary` | `?granularity=month|year&scope` → `[{period, count, coverMediaId}]` |

## Media

| POST | `/media/uploads`      | `{files:[{byteSize, thumbSize}]}` → `[{mediaId, putUrl, thumbPutUrl, expiresAt}]` (quota checked; max 20 MB/file ciphertext, 10 files/entry) |
| ---- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| POST | `/media/:id/complete` | API HEADs the objects, verifies size, marks READY                                                                                            |
| GET  | `/media/:id/url`      | `?variant=full                                                                                                                               | thumb` → short-lived signed GET (authz = parent entry read) |

## Social

| PUT    | `/entries/:id/reactions/:kind` | idempotent add         |
| ------ | ------------------------------ | ---------------------- |
| DELETE | `/entries/:id/reactions/:kind` | remove own             |
| POST   | `/entries/:id/comments`        | `{ciphertext}`         |
| PATCH  | `/comments/:id`                | author                 |
| DELETE | `/comments/:id`                | author or entry author |

## Reports

| POST | `/reports` | `{targetType, targetId?, reason, details?}` (details = consented plaintext) |
| ---- | ---------- | --------------------------------------------------------------------------- |

## Health

`GET /health/live`, `GET /health/ready` (DB + R2 reachable), `GET /version`.

## Admin API (`/v1/admin`, separate auth realm, all mutations audited)

| POST    | `/admin/auth/login`                           | `{email, password, totp}`                                           |
| ------- | --------------------------------------------- | ------------------------------------------------------------------- |
| GET     | `/admin/users`                                | search by email/id, filter status; returns metadata only            |
| GET     | `/admin/users/:id`                            | metadata, sessions count, storage, entry counts by scope, couple id |
| POST    | `/admin/users/:id/suspend` / `/reactivate`    | `{reason}`                                                          |
| DELETE  | `/admin/users/:id`                            | SUPER_ADMIN; schedules deletion                                     |
| GET     | `/admin/couples/:id`                          | members, created, counts                                            |
| GET     | `/admin/reports` · PATCH `/admin/reports/:id` | triage                                                              |
| GET     | `/admin/stats/overview`                       | signups, DAU/WAU/MAU, entries/day, couples formed, storage totals   |
| GET     | `/admin/stats/storage`                        | top users by bytes, growth                                          |
| GET     | `/admin/system`                               | version, uptime, DB size, error rate (from logs/Sentry API)         |
| GET/PUT | `/admin/config/:key`                          | feature flags, quotas, min app version                              |
| GET     | `/admin/audit-log`                            | SUPER_ADMIN                                                         |
| CRUD    | `/admin/admins`                               | SUPER_ADMIN                                                         |

No admin route returns `ciphertext`, `wrapped*`, `kdf*`, `profileCipher` or comment bodies. A contract test asserts this by scanning admin response schemas for forbidden field names.
