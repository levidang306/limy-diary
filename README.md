# Limy — a little diary for two

Limy is a private, end-to-end encrypted diary for couples: each partner keeps a personal diary, both share memories and photos in a common space, browse their timeline, and turn their journey into a PDF memory book.

**Status:** Milestones 0–9 done (foundation, accounts, encryption keys, personal diary, encrypted photos, couple space, shared diary, memory timeline, PDF memory books, memory films on the web, admin dashboard). Next: Milestone 10 — hardening & beta launch.

## Platforms

- iOS, Android and web user app — one Expo (React Native) universal codebase
- Admin dashboard — Vite + React SPA (separate deployment)
- API — NestJS modular monolith, PostgreSQL, Prisma, Cloudflare R2

## Documentation

| Doc                                        | What it covers                                                  |
| ------------------------------------------ | --------------------------------------------------------------- |
| [PRD](docs/PRD.md)                         | MVP scope, user stories, flows, success metrics, open decisions |
| [Architecture](docs/ARCHITECTURE.md)       | Stack choices & trade-offs, repo layout, modules                |
| [Encryption](docs/ENCRYPTION.md)           | Threat model, E2EE design, key hierarchy, honest claims policy  |
| [Security](docs/SECURITY.md)               | Auth, authz, OWASP mapping, logging, backups, testing           |
| [Database](docs/DATABASE.md)               | Prisma schema & permission model                                |
| [API](docs/API.md)                         | REST endpoints (v1)                                             |
| [Deployment](docs/DEPLOYMENT.md)           | Topology, environments, cost estimates                          |
| [Roadmap](docs/DEVELOPMENT_ROADMAP.md)     | Milestones M0–M10, validation plan                              |
| [Market research](docs/MARKET_RESEARCH.md) | Competitors, user needs, feature prioritisation, monetisation   |
| [Changelog](CHANGELOG.md)                  | Release notes                                                   |

## Repository

| Path                 | What                                                                       |
| -------------------- | -------------------------------------------------------------------------- |
| `apps/app`           | Expo app for iOS, Android and web (Expo Router, native tabs / web sidebar) |
| `apps/api`           | NestJS 12 API — Prisma 7, PostgreSQL, health endpoints, structured logging |
| `apps/admin`         | Admin dashboard (Vite + React SPA)                                         |
| `packages/crypto`    | E2EE primitives on libsodium + cross-platform known-answer test vectors    |
| `packages/contracts` | Zod schemas shared by API and clients                                      |
| `packages/design`    | Design tokens (colours, type, spacing, moods)                              |
| `packages/pdf`       | Memory-book PDFs (pdf-lib), laid out on the device                         |
| `packages/film`      | Memory films: storyboard, canvas frames, on-device music, WebCodecs        |
| `infra`              | Local services: Postgres, SeaweedFS (S3, stands in for R2), Mailpit        |

## Getting started

Requirements: Node 24, pnpm 12, Docker.

```bash
pnpm install
pnpm db:up                                   # Postgres :5432, S3 :8333, Mailpit UI :8025
cp apps/api/.env.example apps/api/.env
cp apps/app/.env.example apps/app/.env.local
pnpm --filter @limy/api db:deploy            # apply migrations
pnpm --filter @limy/design --filter @limy/contracts --filter @limy/crypto build
```

Run each in its own terminal:

```bash
pnpm --filter @limy/api dev                  # builds shared packages + Prisma client first · :4000 · emails :8025
pnpm --filter @limy/app exec expo start      # press w for web (http://localhost:8081), i / a for simulators
pnpm --filter @limy/admin dev                # http://localhost:5173
# First admin (prints a one-time enrolment link: password + authenticator app):
pnpm --filter @limy/api build && pnpm --filter @limy/api admin:create --email you@example.com --name "Your Name"
```

The app uses a native module (`react-native-libsodium`), so on iOS/Android it needs a development build (`npx expo run:ios` / `run:android`, or `eas build --profile development`) — Expo Go will not work.

### Checks

```bash
pnpm typecheck && pnpm lint && pnpm test     # what CI runs (plus e2e + build)
pnpm --filter @limy/api test:e2e             # API against the limy_test database
pnpm --filter @limy/crypto bench             # Argon2id timings on this machine
pnpm --filter @limy/app a11y                 # axe accessibility scan of the web app (needs app on :8081 + API)
```

To try pairing locally, use two browser profiles (or two browsers) — each needs its own sign-in.

In dev builds, **Profile → Crypto lab** runs the crypto test vectors and the Argon2id benchmark on the device itself.
