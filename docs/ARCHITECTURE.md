# Limy – System Architecture

Status: **Proposed (v0.1, 2026-11-13)**. Companion docs: [ENCRYPTION.md](ENCRYPTION.md), [DATABASE.md](DATABASE.md), [API.md](API.md), [SECURITY.md](SECURITY.md), [DEPLOYMENT.md](DEPLOYMENT.md).

## 1. Current state of the repository

The repository was empty at the time of this assessment (no code, no git history). There is nothing to preserve; all decisions below are greenfield. Local tooling available on the dev machine: Node 24, npm 11, pnpm 12, Docker 29, PostgreSQL 18 client, git.

### 1.1 M0 versions (pinned at scaffold time, 2026-11-13)

Node 24 · pnpm 12 · TypeScript 6.0 (TS 7 skipped: typescript-eslint and Expo still target 6.x) · Expo SDK 58 / React Native 0.88 / React 19.3 · NestJS 12 (ESM-only) · Prisma ORM 7.10 (Prisma 8 is still a release candidate) · Vite 8 · Zod 4 · libsodium-wrappers-sumo 0.8 / react-native-libsodium 1.7.

## 2. Guiding constraints

- One small team (likely 1–2 developers) → minimise the number of codebases and runtimes.
- E2EE ([ENCRYPTION.md](ENCRYPTION.md)) → all content logic (encrypt, decrypt, search, PDF) runs **on clients**; the server is a thin, authz-heavy storage + sync API.
- Cheap to run → single VPS + object storage; no Redis, queues or microservices until measured need.

## 3. Technology selection

### 3.1 Client apps: one Expo universal app for iOS, Android **and** the user web app

| Option                                                              | Pros                                                                                                                                                                                                      | Cons                                                                                                                                     |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Expo (React Native) + Expo Router, targeting iOS/Android/Web** ✅ | One UI codebase for all three user platforms; same crypto lib (`react-native-libsodium` has a wasm web build); file-based routing on all platforms; EAS builds/updates; consistent design system for free | RN-web is less idiomatic than Next.js for content sites; larger web bundle; some libraries native-only                                   |
| Expo (mobile) + Next.js (web)                                       | Best-in-class web; SSR/SEO                                                                                                                                                                                | Two UI codebases for the same screens; double the work for every feature; SSR is useless for E2EE pages (server can't render ciphertext) |
| Flutter                                                             | Great perf & web support                                                                                                                                                                                  | Dart ≠ TypeScript; no code sharing with Node backend; smaller web-crypto ecosystem                                                       |
| Native Swift + Kotlin + web                                         | Best platform fidelity                                                                                                                                                                                    | 3× cost; unjustifiable for MVP                                                                                                           |

Decision: **Expo + TypeScript + Expo Router**, responsive layouts (bottom tabs on phones, sidebar on ≥ 768 px wide web). Since the web app is behind login and E2EE, SSR/SEO buy nothing there. A static marketing site (later) can be plain Astro/HTML.

Key client libraries: TanStack Query (server state), Zustand (small UI state), `react-native-libsodium`, `expo-secure-store`, `expo-image` (cached image rendering from decrypted blobs), `expo-image-manipulator` (resize/compress, strips EXIF), `expo-image-picker`/`expo-camera`, `expo-notifications`, MiniSearch (local search), `react-native-reanimated` (subtle motion).

### 3.2 Admin dashboard: separate Vite + React SPA

Separate deployable (`admin.limy.app`), separate auth realm. A static SPA is enough (no SEO, no SSR), has no server runtime to attack, and can be put behind Cloudflare Access / IP allow-list for free. Next.js was considered and rejected as unnecessary weight for an internal tool.

_As built (M9):_ plain React 19 + Vite with a tiny hash router, a fetch wrapper that parses every response with the shared contracts, Limy's design tokens as CSS variables, and hand-rolled SVG charts (validated two-colour palette, hover tooltips, table view). TanStack Router/Query and Tailwind were dropped as unnecessary for nine pages; the only extra dependency is `qrcode` for enrolment. Session lives in an HttpOnly cookie, never in JavaScript.

### 3.3 Backend: NestJS modular monolith + PostgreSQL + Prisma

| Option                              | Verdict                                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **NestJS + Prisma + PostgreSQL** ✅ | Opinionated modules map 1:1 to our bounded contexts; guards/interceptors suit centralised authz; mature; TypeScript end-to-end.                                                                              |
| Fastify/Hono + Drizzle              | Lighter and faster, but we'd hand-roll structure that Nest gives us. Fine alternative.                                                                                                                       |
| Supabase / Firebase (BaaS)          | Fast start, but auth + RLS + storage rules become the security boundary in a vendor DSL; harder to keep admin/user separation and audit logs clean; lock-in. E2EE removes much of BaaS's convenience anyway. |

- REST + JSON, versioned under `/v1`. Request/response contracts are **Zod schemas in `@limy/contracts`**, shared by API (validated with NestJS 12's built-in Standard Schema pipe — no extra library) and clients (typed fetch client). OpenAPI generated from them for docs.
- Binary ciphertext travels as base64url strings in JSON for small objects (entries, comments); photos go **directly** to object storage via presigned URLs.
- Redis: **not used** in MVP. Rate limiting uses `@nestjs/throttler` in-memory (single instance) with a Postgres-backed store when we scale to >1 instance.
- Background work: none required in MVP. Emails send inline with retry; orphaned-upload cleanup runs as a daily cron inside the API process (`@nestjs/schedule`). Introduce `pg-boss` (Postgres-based queue) before Redis if needed.

### 3.4 Storage & delivery

- **Cloudflare R2** (S3-compatible, zero egress fees) for encrypted photos. Objects are opaque ciphertext with immutable random keys → aggressively cacheable via Cloudflare CDN with signed, short-lived GET URLs. Locally: SeaweedFS S3 gateway (MinIO stopped publishing Docker images).
- Postgres stores everything else (ciphertext as `bytea`).

### 3.5 PDF generation

`@limy/pdf` builds memory books **on the client** (E2EE requires it) with [pdf-lib](https://pdf-lib.js.org) — chosen in M8 over `@react-pdf/renderer` because it is pure JavaScript (no WebView or Node polyfills on iOS/Android), runs unchanged in browsers, Hermes and Node tests, and embeds JPEG bytes without decoding them (flat memory with 150+ photos). Layout (word wrap, pagination, photo rows, two templates) is our own code in the package.

- Inputs: decrypted entries, the app's own fonts (Fraunces, Be Vietnam Pro — subset-embedded so Vietnamese prints correctly; characters a font can't draw, e.g. emoji, are left out), and a `loadPhoto` callback that downloads + decrypts one photo at a time.
- Web: Blob download. iOS/Android: written to the app cache with `expo-file-system` and handed to the share sheet (`expo-sharing`); cached books are deleted when the Export screen closes.
- Metro: `tslib` (pulled in by pdf-lib) is resolved to its pure-ESM build (`apps/app/metro.config.js`).
- Measured: 200 entries / 150 photos → 186 pages in ~3.5 s (Node, unit test); 120 entries / 57 real encrypted photos → 51 pages in ~1.9 s in the web app, end to end. Phone timing to be measured on a device build.

### 3.5b Memory films

`@limy/film` turns decrypted memories into a short video **in the browser** — again because only the client can read the content:

- **Storyboard** (pure, unit-tested): opening, month/year chapters when they cost ≤ 20 % of the film, photo scenes (≤ 2 per memory) and quotes spread evenly over the period, closing; 0.9 s cross-fades; seeded, so the same memories give the same film.
- **Frames**: Canvas 2D at 30 fps (1080×1920, 1080×1080 or 1920×1080) — Ken Burns camera moves, warm grade, bokeh, light leak, vignette, film grain; "Polaroid" cards sized to each photo's shape over a softened copy of the photo. The app's fonts are loaded with `FontFace` from the same bytes as the PDF.
- **Music**: an I–V–vi–IV piano/pad/bell score generated per film and rendered with `OfflineAudioContext` (synthetic reverb) — no licensed tracks, nothing downloaded.
- **Encoding**: WebCodecs through [mediabunny](https://mediabunny.dev) — MP4 (H.264 + AAC), falling back to WebM (VP9/VP8 + Opus) where AAC can't be encoded (Firefox) so the music survives. Encoding is awaited frame by frame (backpressure); photos are decoded just before their scene (downscaled to ≤ 1.25× the frame) and released after; audio is interleaved in 1-second chunks.
- **Phones**: React Native's engine has no WebCodecs, so the app shows "available on the web for now"; planned: the same package inside a WebView, or a native encoder. `@limy/film` is imported for types only in shared screens so mediabunny never enters the phone bundle.
- Measured in Chrome: 30 s vertical film in ~10 s, 60 s square film in ~22 s (50 memories, 30 photos).

### 3.5c Languages (M10)

English and Vietnamese. The app uses a small typed i18n (`apps/app/src/i18n`): one object per namespace and language, English as the source of truth, Vietnamese typed against it so a missing or extra key fails the build; plurals via `Intl.PluralRules`; dates via `Intl` with the active locale. No i18n library — the needs (two languages, interpolation, plurals) fit in ~150 lines and keep bundles small. The language is the account's `locale` when signed in (set at sign-up from the app's language, changeable in Settings), otherwise the device's or the one picked on the sign-in screen. API errors are translated client-side by error code. Emails and push notifications are written by the API in the recipient's `locale`. Memory books and films get translated labels and the locale for dates.

### 3.5d Accessibility (M10)

Target: WCAG 2.2 AA. Checked automatically on the web build with axe-core (`pnpm --filter @limy/app a11y`: public pages, then a throwaway account through the real sign-up and diary setup, every signed-in screen in light and dark mode and at phone width; the account is deleted at the end). What the code relies on:

- **Colour:** text tokens meet 4.5:1 on every background they're used on (`textMuted` and `primary` were darkened in light mode; selected backgrounds use the lighter `blush200`). Inline links are underlined.
- **Structure:** one `main` landmark per page (the web tab layout, or `AuthScreen` / `Screen landmark` outside it), labelled `navigation`, a level-1 heading per page (`Text heading={1}`), section headings at level 2, per-page browser titles (`useDocumentTitle`), `<html lang>` following the language.
- **Controls:** every pressable has a role and a name; buttons keep their name while showing a spinner; toggle buttons expose pressed/selected state (`toggleState`); fields are labelled by their visible label, with hints and errors linked (`aria-describedby`, `aria-invalid`) and errors announced; error notices are alerts, success notices status messages; a visible `:focus-visible` ring on web.
- **Text size:** text scales with the system setting; capitals are a style (`Text upper`), not `toUpperCase()`, so screen readers read words, not letters; only the calendar grid caps growth (1.6×) so seven days still fit across a phone.
- **Admin dashboard:** semantic HTML; confirmation dialogs are native modal `<dialog>`s (focus kept inside, Escape closes, focus returns to the button that opened them).

Not covered by automation and still to do on devices: VoiceOver / TalkBack walkthroughs of the main flows and the largest text sizes.

### 3.6 Auth

In-house on proven primitives rather than a hosted IdP (keeps cost at €0 and user data in our DB): Argon2id password hashing (`@node-rs/argon2`), short-lived JWT access tokens (15 min, EdDSA) + opaque rotating refresh tokens stored hashed in `sessions`, reuse detection, Google Sign-In via ID-token verification (`google-auth-library`). Email via Resend or Amazon SES (Mailpit locally). Better Auth / Lucia-style libraries were considered; we may adopt Better Auth if implementation time slips, since it supports Prisma.

### 3.7 Tooling

pnpm workspaces + Turborepo, TypeScript 6 strict, Prettier, oxlint (API) / ESLint via `expo lint` (app), Vitest (unit), Jest-expo (RN components), Supertest against a real Postgres test database (API integration; docker compose locally, service container in CI), Playwright (web E2E), Maestro (mobile E2E, later). GitHub Actions CI. Sentry (free tier) for errors with PII scrubbing; pino structured logs.

## 4. Repository layout

```
limy/
├─ apps/
│  ├─ app/          Expo universal app (iOS, Android, Web)
│  ├─ api/          NestJS API
│  └─ admin/        Vite React admin SPA
├─ packages/
│  ├─ contracts/    Zod schemas + typed API client (shared)
│  ├─ crypto/       E2EE primitives & key management (shared by app; test vectors run in Node CI)
│  ├─ design/       Design tokens (colors, type, spacing, radii, motion)
│  ├─ pdf/          Memory-book layout + templates (pdf-lib), runs on the client
│  ├─ film/         Memory films: storyboard, canvas frames, on-device music, WebCodecs encoding
│  └─ config/       Shared tsconfig / eslint presets
├─ infra/
│  ├─ docker-compose.yml   postgres, seaweedfs (S3), mailpit (local dev)
│  └─ deploy/              Caddy, compose.prod.yml, backup scripts
└─ docs/
```

## 5. Backend modules (modular monolith)

| Module          | Responsibility                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `auth`          | Signup, login, Google, refresh, logout, email verification, password reset, session list/revoke                          |
| `users`         | Profile, avatar, account deletion, data export of metadata                                                               |
| `keys`          | Store/fetch wrapped key blobs (UMK wraps, identity key, recovery blob), passphrase-attempt rate limiting                 |
| `couples`       | Couple space lifecycle, invites (create/lookup/accept/decline/revoke), membership, member keys, CSK rotation bookkeeping |
| `entries`       | Personal & shared entries CRUD (ciphertext), drafts, timeline queries by date, share/unshare                             |
| `media`         | Presigned upload/download URLs, quota enforcement, upload confirmation, orphan cleanup                                   |
| `social`        | Reactions, comments                                                                                                      |
| `notifications` | Expo push tokens, notification fan-out (metadata-only text)                                                              |
| `reports`       | User abuse/problem reports                                                                                               |
| `admin`         | Admin auth (separate realm, TOTP), RBAC, user/couple metadata, storage stats, analytics aggregates, config, audit log    |
| `health`        | Liveness/readiness, version, DB/R2 checks                                                                                |
| `common`        | `AccessPolicy` (central authz), logging w/ redaction, error mapping, rate limits                                         |

Rules: modules talk via injected services, not each other's repositories; every query touching user data goes through `AccessPolicy` helpers (`assertCanReadEntry(actor, entryId)` etc.).

## 6. Request flow examples

**Create shared entry with 2 photos**

1. App resizes photos (max 2048 px long edge, JPEG/WebP q≈0.8; thumb 480 px), generates entry DEK, encrypts each photo & thumb as one sealed blob.
2. `POST /v1/media/uploads` (n=2, byte sizes) → API checks quota & membership → returns presigned PUT URLs (size-locked, 10 min).
3. App PUTs ciphertext directly to R2.
4. `POST /v1/entries` with `{scope: SHARED, coupleSpaceId, occurredOn, ciphertext, wrappedDek, wrapKeyVersion, mediaIds}` → API verifies media belong to actor & are uploaded (HEAD), attaches them, stores entry.
5. API sends push to partner: "Minh shared a new memory 💌" (no content).

**Partner opens timeline**
`GET /v1/timeline?scope=all&from=2026-11-01&to=2026-11-30&cursor=…` → metadata + ciphertext (+ thumb GET URLs) → app decrypts locally, renders.

## 7. Non-functional targets (MVP)

- API p95 < 200 ms for reads on a 2 vCPU VPS at 50 rps.
- Timeline page (30 entries) decrypts & renders < 300 ms on mid-range Android.
- Cold start < 2.5 s on mid-range Android.
- Photo upload: compression keeps average stored photo ≤ 400 KB.
- RPO 24 h (nightly encrypted DB backups + R2 versioning), RTO 4 h.

## 8. Things we deliberately postpone

Microservices, Redis, GraphQL, websockets/realtime (pull-to-refresh + push notifications are enough for a diary), Kubernetes, multi-region, AI features, payments, widgets (needs native module; P2), offline-first full sync (MVP: offline drafts only).
