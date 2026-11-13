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

## Couple space (implemented in M5)

| Method | Path                          | Body / Notes                                                                                                                                                                                           |
| ------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/couples/current`            | `{space{id,cskVersion,profileCipher,needsKeyRotation}, me{role,wrappedCsk,sealedCsk,cskVersion}, members[{userId,displayName,role,publicKey,keyStatus}], invite{lookupId,expiresAt}}`; 404 `NO_COUPLE` |
| POST   | `/couples`                    | `{id (client UUID), wrappedCsk, profileCipher?}`; needs a confirmed email (403 `EMAIL_NOT_VERIFIED`) and diary keys; one active space per person (409 `ALREADY_IN_COUPLE`)                             |
| PATCH  | `/couples/current/profile`    | `{cskVersion, profileCipher}` (409 `STALE_KEY_VERSION`)                                                                                                                                                |
| POST   | `/couples/current/invites`    | `{lookupId, kdfSalt, wrappedCsk, proof}`; revokes any previous invite; 409 `COUPLE_FULL` / `KEY_ROTATION_REQUIRED` / `INVITE_CODE_TAKEN`                                                               |
| DELETE | `/couples/current/invites`    | cancel the pending invite                                                                                                                                                                              |
| GET    | `/invites/:lookupId`          | `{spaceId, inviterName, expiresAt, kdfSalt, wrappedCsk, cskVersion}`; 404 / 410 `INVITE_EXPIRED`; 20/min                                                                                               |
| POST   | `/invites/:lookupId/accept`   | `{proof, wrappedCsk}`; wrong proof → 403 `INVALID_INVITE_CODE` (5 strikes revoke the invite); `OWN_INVITE`, `ALREADY_IN_COUPLE`, `COUPLE_FULL`                                                         |
| POST   | `/invites/:lookupId/decline`  | `{proof}`                                                                                                                                                                                              |
| POST   | `/couples/current/leave`      | `{confirm: "LEAVE"}`; immediate; last member out archives the space; otherwise sets `needsKeyRotation`                                                                                                 |
| POST   | `/couples/current/rotate-key` | `{fromVersion, wrappedCsk, profileCipher?}`; only while alone (409 `PARTNER_PRESENT`); revokes open invites                                                                                            |
| POST   | `/couples/current/reshare`    | `{userId, cskVersion, sealedCsk}` — CSK sealed to a partner who reset their diary (`keyStatus: NEEDS_RESHARE`)                                                                                         |
| PUT    | `/couples/current/my-key`     | `{cskVersion, wrappedCsk}` — store your own UMK-wrapped copy (after opening a re-share)                                                                                                                |

The invite code's last 12 characters (the secret) never reach the server; only its 4-char lookup id, the Argon2id salt, the wrapped CSK and a SHA-256 of a one-way proof are stored, and the wrapped CSK is erased once the invite is used, declined, revoked or expired. Everything about a space is resolved from the caller's own active membership — nothing is addressable by space id.

## Entries (personal entries implemented in M3; shared entries arrive in M6)

| Method | Path                   | Body / Notes                                                                                                                                                                                             |
| ------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/entries`             | `?status=PUBLISHED\|DRAFT&deleted=true&from&to&cursor&limit≤100` → `{items, nextCursor}` newest first (keyset on `occurredOn, id`)                                                                       |
| GET    | `/entries/days`        | `?from&to` → `{days: [{date, count}]}` for calendar dots (published, not deleted; no ciphertext)                                                                                                         |
| GET    | `/entries/:id`         | single entry (also when in Recently deleted)                                                                                                                                                             |
| POST   | `/entries`             | `{id (client UUID), scope: PERSONAL, status, occurredOn, ciphertext, wrappedDek, wrapKeyVersion}`; same upload retried → returns the entry; id reused → 409 `ENTRY_EXISTS`; no keys → 404 `KEYS_NOT_SET` |
| PATCH  | `/entries/:id`         | `{revision, status?, occurredOn?, ciphertext?}` → 409 `REVISION_CONFLICT` / `ENTRY_DELETED`                                                                                                              |
| DELETE | `/entries/:id`         | move to Recently deleted (idempotent)                                                                                                                                                                    |
| POST   | `/entries/:id/restore` | back from Recently deleted                                                                                                                                                                               |
| POST   | `/entries/:id/purge`   | delete forever (only from Recently deleted); everything is purged automatically after 30 days                                                                                                            |
| POST   | `/entries/:id/share`   | M6: personal → shared (author only, explicit)                                                                                                                                                            |
| POST   | `/entries/:id/unshare` | M6                                                                                                                                                                                                       |
| POST   | `/entries/rewrap`      | later: key rotation                                                                                                                                                                                      |
| GET    | `/timeline/summary`    | M7                                                                                                                                                                                                       |

Another user's entry is always **404** (never 403). Resetting diary keys (`DELETE /keys`) deletes the personal entries they protected.

## Media (implemented in M4)

| Method | Path                  | Body / Notes                                                                                                                                                                                                                      |
| ------ | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/media/uploads`      | `{items: [{id (client UUID), byteSize, thumbSize}]}` (1–10) → `{items: [{id, putUrl, thumbPutUrl, expiresAt}]}`; PUT URLs are signed for the exact `Content-Length` and live 10 min; 413 `QUOTA_EXCEEDED` (pending uploads count) |
| POST   | `/media/:id/complete` | 204 once both objects exist with the declared sizes; 409 `UPLOAD_INCOMPLETE` otherwise; idempotent                                                                                                                                |
| GET    | `/me/storage`         | `{usedBytes, quotaBytes}`                                                                                                                                                                                                         |

Photos are attached through entries: `mediaIds` (display order) on `POST /entries` and `PATCH /entries/:id` (replaces the set). Only your own READY, unattached photos can be attached (422 `INVALID_MEDIA`). Entries return `media: [{id, position, byteSize, url, thumbUrl, expiresAt}]` with 15-minute signed GET URLs to the **ciphertext**. Unattached uploads and photos removed from an entry are deleted after 24 h; purging an entry deletes its photos immediately.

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
