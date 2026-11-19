# Limy – API Specification (v1, draft)

Base URL: `https://api.limy.app/v1` · JSON · UTF-8 · Contracts defined as Zod schemas in `@limy/contracts` (source of truth; OpenAPI generated at `/v1/docs` in non-production).

## Conventions

- Auth: `Authorization: Bearer <accessToken>` (JWT, 15 min, `aud=limy-app`). The admin API (`/v1/admin/*`) is a separate realm: an opaque admin session in the `limy_admin` HttpOnly cookie plus `X-Limy-Client: admin` on every request. User tokens are ignored there, and the admin cookie means nothing on user routes.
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

| Method | Path                        | Body / Notes                                                                                                                                    |
| ------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/auth/signup`              | `{email, password, displayName, device, locale?: en\|vi}` → 201 `AuthResponse`; sends verification email; 409 `EMAIL_TAKEN`; 5/10 min/IP        |
| POST   | `/auth/login`               | `{email, password, device}` → `AuthResponse`; same 401 for unknown email and wrong password; 10/min/IP + 5 failures/15 min/account              |
| POST   | `/auth/google`              | `{idToken, device, locale?}` → login, link or signup (locale used for new accounts) (see SECURITY.md §2); 404 when `GOOGLE_CLIENT_IDS` is empty |
| POST   | `/auth/refresh`             | `{refreshToken?}` or cookie → rotates the token; replaying an old token after 30 s revokes the session                                          |
| POST   | `/auth/logout`              | `{refreshToken?}` or cookie → 204; public so it works with an expired access token                                                              |
| POST   | `/auth/verify-email`        | `{token}` → 204; single use                                                                                                                     |
| POST   | `/auth/resend-verification` | auth → 202; 3/hour                                                                                                                              |
| POST   | `/auth/password/forgot`     | `{email}` → always 202 (no account enumeration)                                                                                                 |
| POST   | `/auth/password/reset`      | `{token, newPassword}` → 204; verifies the email and revokes every session                                                                      |
| POST   | `/auth/password/change`     | auth, `{currentPassword, newPassword}` → 204; revokes every _other_ session                                                                     |
| GET    | `/auth/sessions`            | auth → `{items: [{id, platform, deviceName, createdAt, lastUsedAt, current}]}`                                                                  |
| DELETE | `/auth/sessions/:id`        | auth → 204; 404 for sessions that aren't yours                                                                                                  |

`AuthResponse` = `{accessToken, expiresIn, refreshToken? (native only), user}`. New passwords found in known breaches return 422 `PASSWORD_BREACHED`.

## Me / Profile

| GET    | `/me`                     | ✅ M1: profile (`couple summary` and `keysInitialized` arrive with M2/M5)                                    |
| ------ | ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| PATCH  | `/me`                     | ✅ M1: `{displayName?, locale?: en\|vi, timezone?}`                                                          |
| POST   | `/me/avatar`              | M4 (needs object storage): presigned upload, server re-encodes to 256 px                                     |
| DELETE | `/me`                     | ✅ M10: `{password?}` deletes the account **now** (password required if set; Google-only: sign-in ≤ 10 min)  |
| PUT    | `/me/push-devices`        | ✅ M6: `{token: ExponentPushToken[…], platform: IOS\|ANDROID}` (upsert; a token moves to the signed-in user) |
| DELETE | `/me/push-devices/:token` | ✅ M6: the app calls it on sign-out                                                                          |

Account deletion (M10) leaves the couple space like `/couples/current/leave` (the partner renews the key), deletes the person's photo objects, their comments and reactions, then the user row (cascading to entries, keys, sessions, devices, memberships, reports filed). The partner keeps the memories they wrote. Admin-scheduled deletions (`DELETE /admin/users/:id`) lock the account at once and are purged by an hourly job after `DELETION_GRACE_DAYS` (7). A confirmation email is sent after the purge.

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

| Method | Path                          | Body / Notes                                                                                                                                                                                                                  |
| ------ | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/couples/current`            | `{space{id,cskVersion,profileCipher,needsKeyRotation}, me{role,wrappedCsk,sealedCsk,cskVersion}, members[{userId,displayName,role,publicKey,keyStatus}], invite{lookupId,expiresAt}}`; 404 `NO_COUPLE`                        |
| POST   | `/couples`                    | `{id (client UUID), wrappedCsk, profileCipher?}`; needs a confirmed email (403 `EMAIL_NOT_VERIFIED`) and diary keys; one active space per person (409 `ALREADY_IN_COUPLE`)                                                    |
| PATCH  | `/couples/current/profile`    | `{cskVersion, profileCipher}` (409 `STALE_KEY_VERSION`)                                                                                                                                                                       |
| POST   | `/couples/current/invites`    | `{lookupId, kdfSalt, wrappedCsk, proof}`; revokes any previous invite; 409 `COUPLE_FULL` / `KEY_ROTATION_REQUIRED` / `INVITE_CODE_TAKEN`                                                                                      |
| DELETE | `/couples/current/invites`    | cancel the pending invite                                                                                                                                                                                                     |
| GET    | `/invites/:lookupId`          | `{spaceId, inviterName, expiresAt, kdfSalt, wrappedCsk, cskVersion}`; 404 / 410 `INVITE_EXPIRED`; 20/min                                                                                                                      |
| POST   | `/invites/:lookupId/accept`   | `{proof, wrappedCsk}`; wrong proof → 403 `INVALID_INVITE_CODE` (5 strikes revoke the invite); `OWN_INVITE`, `ALREADY_IN_COUPLE`, `COUPLE_FULL`                                                                                |
| POST   | `/invites/:lookupId/decline`  | `{proof}`                                                                                                                                                                                                                     |
| POST   | `/couples/current/leave`      | `{confirm: "LEAVE"}`; immediate; last member out archives the space; otherwise sets `needsKeyRotation`                                                                                                                        |
| POST   | `/couples/current/rotate-key` | `{fromVersion, wrappedCsk, profileCipher?, rewraps: [{entryId, wrappedDek}]}`; only while alone (409 `PARTNER_PRESENT`); `rewraps` must cover every shared entry of the space (409 `REWRAP_INCOMPLETE`); revokes open invites |
| GET    | `/couples/current/entry-keys` | M6: `{cskVersion, items: [{entryId, wrappedDek, wrapKeyVersion}]}` — every shared entry's CSK-wrapped key (incl. drafts and Recently deleted), for rotation                                                                   |
| POST   | `/couples/current/reshare`    | `{userId, cskVersion, sealedCsk}` — CSK sealed to a partner who reset their diary (`keyStatus: NEEDS_RESHARE`)                                                                                                                |
| PUT    | `/couples/current/my-key`     | `{cskVersion, wrappedCsk}` — store your own UMK-wrapped copy (after opening a re-share)                                                                                                                                       |

The invite code's last 12 characters (the secret) never reach the server; only its 4-char lookup id, the Argon2id salt, the wrapped CSK and a SHA-256 of a one-way proof are stored, and the wrapped CSK is erased once the invite is used, declined, revoked or expired. Everything about a space is resolved from the caller's own active membership — nothing is addressable by space id.

## Entries (personal entries implemented in M3; shared entries in M6)

| Method | Path                   | Body / Notes                                                                                                                                                                                                                                                                                                                                      |
| ------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/entries`             | `?scope=PERSONAL\|SHARED\|ALL&status=PUBLISHED\|DRAFT&deleted=true&from&to&cursor&limit≤100` → `{items, nextCursor}` newest first (keyset on `occurredOn, id`). `SHARED` = the caller's current couple space                                                                                                                                      |
| GET    | `/entries/days`        | `?from&to&scope` → `{days: [{date, count}]}` for calendar dots (published, not deleted; no ciphertext)                                                                                                                                                                                                                                            |
| GET    | `/entries/:id`         | single entry (also when in Recently deleted)                                                                                                                                                                                                                                                                                                      |
| POST   | `/entries`             | `{id (client UUID), scope, coupleSpaceId (SHARED only), status, occurredOn, ciphertext, wrappedDek, wrapKeyVersion}`; same upload retried → returns the entry; id reused → 409 `ENTRY_EXISTS`; no keys → 404 `KEYS_NOT_SET`; SHARED needs your current space (404 / `NO_COUPLE`) and `wrapKeyVersion` = its CSK version (409 `STALE_KEY_VERSION`) |
| PATCH  | `/entries/:id`         | `{revision, status?, occurredOn?, ciphertext?}` → 409 `REVISION_CONFLICT` / `ENTRY_DELETED`                                                                                                                                                                                                                                                       |
| DELETE | `/entries/:id`         | move to Recently deleted (idempotent)                                                                                                                                                                                                                                                                                                             |
| POST   | `/entries/:id/restore` | back from Recently deleted                                                                                                                                                                                                                                                                                                                        |
| POST   | `/entries/:id/purge`   | delete forever (only from Recently deleted); everything is purged automatically after 30 days                                                                                                                                                                                                                                                     |
| POST   | `/entries/:id/share`   | ✅ M6: `{revision, coupleSpaceId, wrappedDek, wrapKeyVersion}` — personal → shared (author only); only the key wrap changes                                                                                                                                                                                                                       |
| POST   | `/entries/:id/unshare` | ✅ M6: `{revision, wrappedDek, wrapKeyVersion}` — back to personal (author only); its reactions and comments are deleted                                                                                                                                                                                                                          |
| POST   | `/entries/rewrap`      | later: key rotation                                                                                                                                                                                                                                                                                                                               |

Another user's entry is always **404** (never 403). Read access: your own personal entries, plus **published, not deleted** shared entries of the couple space you are in now (shared drafts and Recently deleted stay the author's). Write access (edit, delete, restore, purge, share/unshare): the author only, and for shared entries only while still in that space — someone who leaves loses access to all of the space's memories, including the ones they wrote. Entries also return `authorId`, `coupleSpaceId`, `reactions: [{userId, kind}]` and `commentCount`. Resetting diary keys (`DELETE /keys`) deletes the personal entries they protected.

## Timeline (implemented in M7)

| Method | Path                | Body / Notes                                                                                                                                                                                     |
| ------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/timeline/summary` | `?scope=PERSONAL\|SHARED\|ALL (default ALL)&granularity=month\|year` → `{buckets: [{period, entryCount, photoCount, firstDay, lastDay, covers: Entry[≤4]}]}` newest first; empty periods omitted |

Buckets count published, not-deleted entries under the same access rules as `GET /entries`. `covers` are the period's latest entries that have photos (full entries, so the app can unwrap their keys and decrypt the thumbnails for the collage). The day view is `GET /entries?scope=…` paged by cursor; `to=<date>` starts it on or before a date (jump-to-date). Search stays on the device.

## Media (implemented in M4)

| Method | Path                  | Body / Notes                                                                                                                                                                                                                      |
| ------ | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/media/uploads`      | `{items: [{id (client UUID), byteSize, thumbSize}]}` (1–10) → `{items: [{id, putUrl, thumbPutUrl, expiresAt}]}`; PUT URLs are signed for the exact `Content-Length` and live 10 min; 413 `QUOTA_EXCEEDED` (pending uploads count) |
| POST   | `/media/:id/complete` | 204 once both objects exist with the declared sizes; 409 `UPLOAD_INCOMPLETE` otherwise; idempotent                                                                                                                                |
| GET    | `/me/storage`         | `{usedBytes, quotaBytes}`                                                                                                                                                                                                         |

Photos are attached through entries: `mediaIds` (display order) on `POST /entries` and `PATCH /entries/:id` (replaces the set). Only your own READY, unattached photos can be attached (422 `INVALID_MEDIA`). Entries return `media: [{id, position, byteSize, url, thumbUrl, expiresAt}]` with 15-minute signed GET URLs to the **ciphertext**. Unattached uploads and photos removed from an entry are deleted after 24 h; purging an entry deletes its photos immediately.

## Social (implemented in M6 — shared entries only)

| Method | Path                           | Body / Notes                                                                                            |
| ------ | ------------------------------ | ------------------------------------------------------------------------------------------------------- |
| PUT    | `/entries/:id/reactions/:kind` | idempotent add; `kind` ∈ heart, hug, laugh, wow, cry (422 otherwise); no push                           |
| DELETE | `/entries/:id/reactions/:kind` | remove your own                                                                                         |
| GET    | `/entries/:id/comments`        | `{items: [{id, entryId, authorId, ciphertext, createdAt, editedAt}]}` oldest first                      |
| POST   | `/entries/:id/comments`        | `{id (client UUID), ciphertext}` — sealed with the entry's DEK; idempotent; notifies the entry's author |
| PATCH  | `/comments/:id`                | `{ciphertext}` — comment author only                                                                    |
| DELETE | `/comments/:id`                | comment author or entry author; soft delete, ciphertext erased                                          |

Push notifications are content-free: `"<name> shared a new memory 💌"` (a shared entry is published) and `"<name> left a note on a memory"` (to the entry's author), with `data: {type, entryId}` only. Tokens Expo reports as `DeviceNotRegistered` are deleted.

## Reports

| POST | `/reports` | `{targetType: APP\|PARTNER, reason: BUG\|ACCOUNT\|SAFETY\|PRIVACY\|OTHER, details}` → `{id, createdAt}`; 5/hour |
| ---- | ---------- | --------------------------------------------------------------------------------------------------------------- |

`details` is plaintext the reporter typed after being told it goes to the Limy team; nothing from the diary is attached. `PARTNER` reports are about the reporter's **current** partner, resolved by the server (clients can't name a target); 404 `NO_COUPLE` without one.

## Config

| GET | `/config` | public · `{signupsOpen, maintenanceMessage, features: {memoryFilms}}` (cached 60 s) |
| --- | --------- | ----------------------------------------------------------------------------------- |

Values are managed in the admin dashboard (`/admin/config`). `signups.enabled=false` makes signup (incl. new Google accounts) return 403 `SIGNUPS_CLOSED`; `storage.quotaBytes` overrides `STORAGE_QUOTA_BYTES`.

## Health

`GET /health/live`, `GET /health/ready` (DB + R2 reachable), `GET /version`.

## Admin API (`/v1/admin`, separate realm, every mutation audited)

Every request needs `X-Limy-Client: admin` (forces a CORS preflight, so only the allow-listed dashboard origin can use the cookie). Sessions: opaque token in `limy_admin` (HttpOnly, SameSite=Strict, `Path=/v1/admin`), 30 min idle / 12 h absolute, checked against the database on every request. Every handler declares the capability it needs (DATABASE §3.1); a handler without one is refused for everyone, and any route under `/v1/admin` is in the admin realm even without the decorator.

| Method   | Path                                                                         | Who      | Notes                                                                                                 |
| -------- | ---------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| POST     | `/admin/auth/login`                                                          | —        | `{email, password, totp}` → cookie. One generic error; per-account lockout; codes can't be reused     |
| POST     | `/admin/auth/logout` · GET `/admin/auth/me`                                  | any      |                                                                                                       |
| POST     | `/admin/auth/enroll/start`                                                   | —        | `{token}` from an enrolment link → `{email, displayName, otpauthUri, secret}` (same secret on repeat) |
| POST     | `/admin/auth/enroll/finish`                                                  | —        | `{token, password (≥ 12), totp}` → cookie; the link is spent                                          |
| GET      | `/admin/users` · `/admin/users/:id`                                          | SA, SUP  | `q` = email substring or id, `status`, cursor. Detail: counts, storage, devices, couple, history      |
| POST     | `/admin/users/:id/suspend` · `/reactivate`                                   | SA, SUP  | `{reason}`. Suspend revokes sessions + push tokens. Cancelling a scheduled deletion: SA only          |
| DELETE   | `/admin/users/:id`                                                           | SA       | `{reason}` → `PENDING_DELETION` (locked now; purged by the M10 job after the grace period)            |
| GET      | `/admin/couples` · `/admin/couples/:id`                                      | SA, SUP  | members, dates, shared-entry/photo counts, key version, pending invites — never the encrypted profile |
| GET      | `/admin/reports` · PATCH `/admin/reports/:id`                                | SA, SUP  | queue per status with counts; `{status, note?}`                                                       |
| GET      | `/admin/stats/overview`                                                      | all      | totals, active people (1/7/30 d from session use), 30 daily series (UTC)                              |
| GET      | `/admin/stats/storage`                                                       | all      | totals, daily growth, quota-use distribution; largest accounts only for roles that can view people    |
| GET      | `/admin/system`                                                              | all      | version, uptime, DB + object-storage checks, DB size, memory, request/5xx counters since start        |
| GET      | `/admin/config` · PUT `/admin/config/:key`                                   | all · SA | known keys only, validated by `CONFIG_DEFINITIONS` (contracts)                                        |
| GET      | `/admin/audit-log`                                                           | SA       | filter by admin, action prefix, target; cursor                                                        |
| GET/POST | `/admin/admins` · PATCH `/admin/admins/:id` · POST `/admin/admins/:id/reset` | SA       | invite (returns a one-time enrolment link, 72 h), role/disable (not yourself; ≥ 1 active SA), reset   |

SA = SUPER_ADMIN, SUP = SUPPORT. Responses are serialised through the contract schemas (unknown fields stripped). No admin response contains ciphertext, wrapped keys, KDF parameters, nonces, storage object keys or comment bodies: `packages/contracts/src/admin.test.ts` walks every admin response schema for forbidden field names, and `apps/api/test/admin.e2e-spec.ts` scans real responses for stored ciphertext and key blobs.

The first admin is created on the server: `pnpm --filter @limy/api admin:create --email … --name … [--role …]` prints an enrolment link.
