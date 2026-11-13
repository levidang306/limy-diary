# Changelog

All notable changes to Limy are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer once code ships.

## [Unreleased]

### Added — Milestone 1 (authentication)

- API: signup, login, Google ID-token sign-in, refresh-token rotation with reuse detection, logout, email verification, forgot/reset/change password, signed-in devices list with remote sign-out, `GET/PATCH /v1/me`.
- Security: Argon2id passwords, breached-password check (HIBP k-anonymity), EdDSA access tokens checked against the session on every request, HttpOnly SameSite=Strict refresh cookie for web plus a required client header, per-IP rate limits and a per-account login lockout, single-use hashed email tokens delivered in URL fragments, deny-by-default auth guard.
- App: sign in (with intro), sign up, forgot/reset password, email confirmation, verify-email banner, signed-in devices, change password, sign out; protected routes; session restore on launch.
- 25 auth e2e tests against Postgres; local mail via Mailpit; `keys:jwt` script for the production signing key.

### Fixed

- `pnpm --filter @limy/api dev` now loads `apps/api/.env` (it crashed with `DATABASE_URL` undefined).

### Changed

- Photos are encrypted as a single AEAD message instead of libsodium secretstream (not available in react-native-libsodium). Sealed blobs carry their own nonce, so the `nonce` columns were dropped from the schema.
- Local S3 is SeaweedFS (MinIO no longer publishes Docker images). API dev port is 4000.

### Added

- 2026-11-13 — **M0 foundation:** pnpm + Turborepo monorepo; Expo SDK 58 app (native tabs on iOS/Android, responsive sidebar/bottom bar on web, Limy design system, placeholder screens, Crypto lab); NestJS 12 API with Prisma 7, env validation, health/version endpoints, uniform error envelope, request ids, redacted logs, Helmet, strict CORS; Vite admin skeleton with live system health; `@limy/crypto` (XChaCha20-Poly1305 sealing with context binding, Argon2id, recovery codes, key wrapping, user key setup/unlock) with frozen cross-platform test vectors; docker compose (Postgres, SeaweedFS S3, Mailpit); GitHub Actions CI; API Dockerfile.
- 2026-11-13 — Initial product & technical planning: PRD, architecture, encryption design & threat model, security architecture, database schema & permission model, API spec, deployment & cost estimate, development roadmap, market research.
