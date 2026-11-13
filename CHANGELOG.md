# Changelog

All notable changes to Limy are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer once code ships.

## [Unreleased]

### Changed

- Photos are encrypted as a single AEAD message instead of libsodium secretstream (not available in react-native-libsodium). Sealed blobs carry their own nonce, so the `nonce` columns were dropped from the schema.
- Local S3 is SeaweedFS (MinIO no longer publishes Docker images). API dev port is 4000.

### Added

- 2026-11-13 — **M0 foundation:** pnpm + Turborepo monorepo; Expo SDK 58 app (native tabs on iOS/Android, responsive sidebar/bottom bar on web, Limy design system, placeholder screens, Crypto lab); NestJS 12 API with Prisma 7, env validation, health/version endpoints, uniform error envelope, request ids, redacted logs, Helmet, strict CORS; Vite admin skeleton with live system health; `@limy/crypto` (XChaCha20-Poly1305 sealing with context binding, Argon2id, recovery codes, key wrapping, user key setup/unlock) with frozen cross-platform test vectors; docker compose (Postgres, SeaweedFS S3, Mailpit); GitHub Actions CI; API Dockerfile.
- 2026-11-13 — Initial product & technical planning: PRD, architecture, encryption design & threat model, security architecture, database schema & permission model, API spec, deployment & cost estimate, development roadmap, market research.
