# Limy – Security Architecture

Status: **Proposed (v0.1, 2026-11-13)**. Content encryption is specified in [ENCRYPTION.md](ENCRYPTION.md); this document covers everything around it.

## 1. Principles

1. Content is E2EE — the server is treated as untrusted for confidentiality, trusted only for availability and access control of ciphertext.
2. Deny by default: every endpoint requires auth unless explicitly marked public; every resource read goes through `AccessPolicy`.
3. Users and admins are separate realms (tables, token audiences, apps, domains).
4. No secrets in clients, logs, URLs or analytics.

## 2. Authentication & sessions

_Implemented in M1 (`apps/api/src/auth`), covered by `apps/api/test/auth.e2e-spec.ts`. Deviations from the plan below: refresh-token reuse is detected per session (previous-token hash) with a 30 s grace window for client retries; the per-account login limiter is in memory (single API instance); new-device login emails are not sent yet._

- Passwords: Argon2id (`m=19 MiB, t=2, p=1` minimum, OWASP 2024+), min length 8, max 128, checked against a breached-password list (k-anonymity HIBP API or local top-100k list).
- Login throttling: 5 failures / 15 min per account + per-IP limits; generic error messages; constant-time compare.
- Access JWT: 15 min, EdDSA signed, `sub`, `sid`, `aud`; key rotation via `kid`. Validated on every request; session revocation is checked against `sessions.revokedAt` for sensitive operations (cheap, indexed).
- Refresh tokens: 256-bit opaque, stored as SHA-256, rotated on every use, family revoked on reuse.
- Web: refresh token in `HttpOnly; Secure; SameSite=Strict` cookie; access token in memory only. Mobile: refresh token in Keychain/Keystore via `expo-secure-store`.
- Google: verify ID token signature, `aud`, `iss`, `exp`, `email_verified`. Existing verified account with the same email → link. Existing **unverified** account → the Google-verified owner takes it over: the password set by whoever registered the address is removed and its sessions revoked (account pre-hijacking defence).
- Email verification required before creating/joining a couple space.
- "Recent login" (≤ 10 min) required for: account deletion, password change, passphrase change, recovery code regeneration.
- New-device login email notification.

## 3. Authorization

- Central `AccessPolicy` service with explicit functions per resource; controllers cannot call Prisma directly for user data.
- 404 for resources the actor cannot see.
- **IDOR test matrix** (automated): for every endpoint, three users — owner, partner, stranger in another couple — and assertions for each verb. Runs in CI against a real Postgres (Testcontainers). New endpoints fail CI if not registered in the matrix.
- Optional defense-in-depth (post-MVP): Postgres Row-Level Security with `SET LOCAL app.user_id` per transaction.

### 3.1 Admin realm (implemented in M9, `apps/api/src/admin`)

- **Separate accounts and sessions.** `AdminUser`/`AdminSession` tables; an opaque 256-bit session token in an HttpOnly, `SameSite=Strict`, `Path=/v1/admin` cookie (hash stored), 30 min idle and 12 h absolute timeouts, checked on every request. User access tokens are ignored on admin routes and the admin cookie on user routes (both directions tested).
- **CSRF:** every admin request must send `X-Limy-Client: admin`, which forces a CORS preflight that only allow-listed origins pass. The dashboard has no token in JavaScript-readable storage.
- **Login:** Argon2id password (≥ 12 characters, breach-checked) + RFC 6238 TOTP (SHA-1, 30 s, ±1 step); a code is spent on use (no replay, race-safe). One generic error for every failure, per-account lockout (5 / 15 min) plus 5 logins/min per IP; failures for real admin accounts are audited with the failing factor.
- **Enrolment, not shared secrets.** Admins are invited (or reset) with a one-time link valid 72 h; the person scans their own authenticator QR and sets their own password. The first admin comes from a server-side CLI (`admin:create`). TOTP secrets are sealed at rest with AES-256-GCM under `ADMIN_TOTP_ENC_KEY` (HKDF-separated from the audit-IP key).
- **RBAC, fail closed:** each handler declares a capability from `ADMIN_CAPABILITIES` (contracts); the global admin guard refuses handlers without one and treats every `/v1/admin` path as admin realm even if a controller forgot the decorator. Role changes and disabling end the admin's sessions; you can't change yourself and the last active super admin can't be removed.
- **Audit:** every admin mutation (and login/logout/enrolment) writes an `AdminAuditLog` row in the same transaction; a database trigger rejects `UPDATE`/`DELETE` on that table. IPs are stored as keyed hashes. An e2e test enumerates every non-GET admin route and fails if one isn't exercised and audited.
- **Data minimisation:** admin responses are parsed through contract schemas (undeclared fields are stripped); a contract test rejects content/key-like field names and an e2e test scans real responses for stored ciphertext, wrapped keys and object keys.

## 4. OWASP Top 10 mapping

| Risk                       | Mitigation                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| A01 Broken access control  | AccessPolicy, IDOR matrix, 404-on-deny, admin realm separation                                                     |
| A02 Cryptographic failures | TLS 1.2+ (HSTS preload), E2EE content, Argon2id, libsodium only, no custom primitives                              |
| A03 Injection              | Prisma parameterised queries; raw SQL only via tagged templates; Zod validation on all input                       |
| A04 Insecure design        | Threat model in ENCRYPTION.md; design reviews per milestone                                                        |
| A05 Misconfiguration       | Helmet headers, strict CORS allow-list, no stack traces in prod, Swagger disabled in prod, least-privilege DB role |
| A06 Vulnerable components  | Renovate + `pnpm audit` in CI, lockfile, minimal deps                                                              |
| A07 Auth failures          | §2                                                                                                                 |
| A08 Integrity failures     | Signed mobile builds; CI-only deploys; SRI + CSP on web; AEAD with associated data on all ciphertext               |
| A09 Logging failures       | Structured logs, audit log for admins, auth events logged (without secrets), alerting on auth anomalies            |
| A10 SSRF                   | Server never fetches user-supplied URLs; R2 access via SDK with fixed endpoint                                     |

## 5. Web client hardening

- CSP: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data: https://media.limy.app; connect-src 'self' https://api.limy.app https://*.r2.cloudflarestorage.com; frame-ancestors 'none'; object-src 'none'`.
- No third-party analytics or tag managers on app pages (privacy + E2EE integrity). Product analytics are first-party and event-only (see §8).
- Decrypted images rendered from `blob:` URLs, revoked on unmount.

## 6. Object storage

- Private bucket, no public listing; access only through presigned URLs (PUT 10 min, size-locked via `Content-Length` condition; GET 15 min).
- Object keys are random (no user ids or dates in keys).
- R2 object versioning / lifecycle rules for backup; content is ciphertext, so a bucket leak exposes only sizes/counts.

## 7. Secrets & configuration

- Secrets via environment injected at deploy (Docker secrets / `.env` with `0600` on server, later Doppler/1Password if team grows). Never committed; `gitleaks` in CI.
- Separate credentials per environment; production DB not reachable from the internet (Docker network only, SSH tunnel for admins).
- JWT signing keys and the admin-TOTP encryption key are the only server-side crypto secrets; none can decrypt user content.

## 8. Logging, monitoring & privacy

- pino JSON logs with redaction paths for `authorization`, `cookie`, `password`, `*.ciphertext`, `*.wrapped*`, `refreshToken`, `idToken`.
- Request bodies are never logged for `/entries`, `/keys`, `/couples`, `/comments`.
- Sentry with `sendDefaultPii: false`, beforeSend scrubbing, breadcrumbs without request bodies.
- Product analytics: first-party events (`entry_created{scope, hasPhotos}`, `invite_accepted`, `export_generated{template}`) with no content, stored in Postgres; aggregated for the admin dashboard.

## 9. Backups

- Nightly `pg_dump` → compressed → encrypted with `age` (public key on server, private key offline with founders) → uploaded to a separate R2 bucket / Backblaze B2 with 30-day retention. Monthly restore test. _Implemented in M10:_ `apps/api/scripts/backup` streams the dump into age (no plaintext on disk), and the restore drill authenticates the whole file before touching a database — see [RUNBOOKS.md](RUNBOOKS.md) §1.
- Backups contain only ciphertext for content, but still include emails and metadata, hence encryption.

## 10. Abuse & safety

- Reports go to the admin queue. Admins cannot see content; reporters may attach consented decrypted content.
- Account suspension stops writes and logins; doesn't delete data immediately.
- Couple-safety: either partner can leave at any time without the other's approval; leaving immediately revokes access (see ENCRYPTION §6.7). Copy in the app explains what "leave" means.

## 11. Security testing plan

- Unit/integration: auth flows, token rotation/reuse, IDOR matrix, admin-route forbidden-field test, rate limits, account deletion, HTTP hardening (headers, CORS, error envelope, body size — `apps/api/test/security-headers.e2e-spec.ts`).
- Crypto: test vectors cross-platform, tamper tests (ENCRYPTION §11).
- DAST: OWASP ZAP baseline scan against staging in CI (weekly) — `.github/workflows/zap.yml`, enabled by setting the `ZAP_TARGET_URL` repository variable; accepted findings with reasons in `.zap/rules.tsv`.
- Dependency & secret scanning in CI.
- Pre-launch: external pentest + crypto review (budget ~$3–8k, or a focused review of `@limy/crypto` + key flows at minimum).

## 12. Compliance notes

- GDPR-style rights: export (client-side full export incl. decrypted content), deletion (30-day grace), privacy policy listing exactly the §7 metadata of ENCRYPTION.md.
- Vietnam's Decree 13/2023 on personal data protection (and its successor law) applies if targeting Vietnamese users — consent records and a data-processing impact assessment are required; review before launch.
- App Store / Play data-safety forms must match ENCRYPTION §7.
