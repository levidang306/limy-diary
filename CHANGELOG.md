# Changelog

All notable changes to Limy are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer once code ships.

## [Unreleased]

### Added — Milestone 10, part 3 (accessibility)

- `pnpm --filter @limy/app a11y`: axe-core (WCAG 2.2 AA + best practices) over every web screen in light and dark mode and at phone width, using a throwaway account it creates through the real sign-up and diary setup and deletes afterwards. It reports no violations; the admin dashboard was checked the same way.
- Per-page browser titles, `<html lang>` that follows the language, landmarks (main, labelled navigation) and one level-1 heading per page; a visible keyboard focus ring; an announced loading state instead of a blank page on web.

### Changed

- Light-mode colours meet WCAG AA contrast: muted text `#76655F` (was `#8C7B75`), rose `#B5475F` (was `#C8566E`), selected backgrounds `#FCE3E8`. Inline links are underlined.
- Form fields: the visible label names the field (it read "PASSWORD" before and the label link was broken by spaces in the id), hints and errors are linked to the field and errors are announced. Capitals are now a text style, so screen readers read words rather than letters.
- Buttons keep their name while busy; calendar days, reactions and year chips report their pressed state; the web tab bar is a navigation with the current page marked; success notices are announced. Calendar text scales up to 1.6× so the month still fits.
- Admin: confirmation dialogs are native modal dialogs (focus stays inside, Escape closes, focus returns to the button); sign-in and enrolment pages have a main landmark and a heading; report filters are toggle buttons; config switches are named after their setting.

### Added — Milestone 10, part 2 (English & Vietnamese)

- The whole app in English and Vietnamese: a small typed i18n (`apps/app/src/i18n`, ~600 messages per language; a missing Vietnamese key fails the build), plurals, dates and numbers in the active language, API errors translated by code.
- Language switch on the sign-in screens and in Settings. A language picked before signing in is saved to the account; new accounts keep the language they signed up in (`locale` on signup and Google sign-in).
- Emails (confirm email, reset password, account deleted) and push notifications are written in the recipient's language. 2 new e2e tests.
- Memory books and films come out in the app's language (labels, dates, “days together”); the embedded fonts cover all Vietnamese diacritics.
- Vietnamese privacy policy and terms.

### Fixed

- After signing in or out the app could open the Terms page instead of Unlock / Sign in: every guarded route group now redirects explicitly.

### Added — Milestone 10, part 1 (deletion, legal, backups, hardening)

- Account deletion: Settings → Delete account (password or a recent sign-in, typed confirmation) deletes at once — leaves the couple space (partner renews the key), deletes photo objects, notes, reactions and the account; the partner keeps their own memories; a confirmation email follows. Admin-scheduled deletions are purged by an hourly job after 7 days (`DELETION_GRACE_DAYS`); the admin page shows the date. 4 e2e tests.
- Privacy policy and terms of use in the app (Settings, and linked from sign-up with the 16+ age line), written to match the actual data flows; legal review checklist in `docs/legal/README.md`.
- Encrypted database backups: `pnpm --filter @limy/api backup` (pg_dump streamed into age, uploaded to a separate bucket, retention), `backup:restore` with a monthly `--test` drill that authenticates the whole file before restoring, `backup:keygen`. The API image now ships the Postgres 16 client.
- `docs/RUNBOOKS.md`: backups and restores, deploy/rollback, incidents, key rotation, people's requests.
- HTTP hardening e2e tests (security headers, CORS allow-list, error envelope, body size) and a weekly OWASP ZAP baseline workflow for staging.

### Added — Milestone 9 (admin dashboard)

- API admin realm (`/v1/admin`): separate admin accounts and HttpOnly session cookie (30 min idle / 12 h), password + TOTP login with one-time codes and per-account lockout, invite/reset by one-time enrolment link, `admin:create` CLI for the first admin, TOTP secrets sealed with `ADMIN_TOTP_ENC_KEY`. Role-based access (Super admin / Support / Analyst) that fails closed.
- People (search, metadata, devices, counts, admin history), suspend / reactivate / schedule deletion with a required reason; couples (members, counts, key state); reports queue; overview, storage and system pages; config flags (sign-ups open, photo quota, app notice, memory films); audit log; admin accounts.
- Append-only audit log (database trigger) written in the same transaction as each change; IPs stored as keyed hashes.
- `GET /config` (public) and `POST /reports`; sign-ups can be closed (`SIGNUPS_CLOSED`) and the photo quota changed without a deploy.
- Guarantees as tests: a contract test for content/key-like fields in admin responses, an e2e scan of real admin responses for planted ciphertext and key blobs, the RBAC matrix on every route, and a check that every admin mutation route is audited. 13 new e2e tests, 4 TOTP unit tests (RFC 6238 vectors).
- Admin dashboard (`apps/admin`): sign-in with authenticator code, QR enrolment, sidebar per role, charts with hover and table view.
- App: Settings → Report a problem (says plainly that what you write is sent unencrypted; safety reports can be about your partner without telling them), the team's notice on every screen, sign-ups-closed notice, films hidden when switched off.

### Added — Memory films (after Milestone 8)

- `@limy/film`: romantic memory videos made in the browser — seeded storyboard (opening, chapters when they fit, photos with Ken Burns moves and captions, quotes, closing), Canvas 2D renderer with warm grade, bokeh, light leaks, vignette and grain; two looks (Warm film, Polaroid) and three shapes (9:16, 1:1, 16:9); a piano/pad score composed and rendered on the device; MP4 (H.264 + AAC) or WebM (VP9 + Opus) via WebCodecs (mediabunny). 11 unit tests for storyboard, score and text.
- App: Memories → 🎬 Film (also linked from Export): what goes in, period, look, shape, length, title, music, days together; progress with cancel; in-app player and download. Phones show "on the web for now".
- Export and Film share one scope picker; it now defaults to Our Complete Journey even when the couple space finishes loading after the screen opens.

### Fixed

- Selected options, tabs and toggles are announced to screen readers on the web (`aria-*` props instead of `accessibilityState`, which React Native Web ignores).

### Added — Milestone 8 (PDF memory books)

- `@limy/pdf`: platform-agnostic memory-book builder on pdf-lib — two templates (Polaroid, Classic), cover with photo, optional dedication page, month sections, entries with date/mood/author labels, photo layouts (framed or plain, cropped rows), page numbers, closing page; Vietnamese-safe embedded fonts, unsupported characters dropped, progress + cancel. 9 unit tests incl. a 200-entry / 150-photo book.
- App: Settings → Export our journey — My Diary · Our Memories · Our Complete Journey; all time, a year, a month or a date range; template, cover title, first-page message, photos on/off, days together. Generated on the device (download on web, share sheet on phones); unreadable entries and failed photos are reported, never silently dropped.
- Metro config: resolve `tslib` to its ESM build (needed by pdf-lib on web).

### Added — Milestone 7 (memory timeline)

- API: `GET /timeline/summary` — month or year buckets with entry and photo counts and up to four cover entries for collages, under the same access rules as entries. 3 new e2e tests (bucketing, drafts/deleted excluded, cover cap, Mine/Ours/All isolation).
- App: Memories tab — polaroid wall by month or year with encrypted photo collages, a virtualized day-by-day feed that loads older memories as you scroll, All / Mine / Ours, on-device search, and jump to any date (calendar with dots and year chips). Year → months → days drill-down.

### Added — Milestone 6 (shared diary)

- API: shared entries (`scope=SHARED` with the couple key), `scope` filter on lists and calendar days, `POST /entries/:id/share|unshare`, reactions and encrypted comments (`/entries/:id/reactions/:kind`, `/entries/:id/comments`, `/comments/:id`), push-device registration and content-free Expo push notifications, `GET /couples/current/entry-keys`; key rotation now requires re-wrapping every shared entry. Access rules live in the queries: partners read only published shared entries of their current space, only authors write, leavers lose access. 9 new e2e tests (partner isolation for personal entries, author-only writes, share/unshare, reactions/comments rules, notification content, rotation).
- App: Our Diary (calendar + shared memories with author), "Shared memory" in Write, Share with partner / Make private on your entries (with confirmations), reactions and notes on shared memories, shared entries on Home, push registration on iOS/Android with tap-to-open.

### Fixed

- Shared memories showed as unreadable when a screen loaded before the couple key was ready.

### Added — Milestone 5 (couple space)

- `@limy/crypto` couple module: invite codes (tolerant parsing), Argon2id invite keys with one-way proofs, CSK wrapping per member, encrypted couple profile, sealed-box re-share and safety codes.
- API: `/v1/couples` (create, current, profile, invites, leave, rotate-key, reshare, my-key) and `/v1/invites/:lookupId` (view, accept, decline). Confirmed email + diary keys required; one active space per person; one live invite per space; 5-strike invite revocation; database-enforced uniqueness. 11 new e2e tests incl. isolation, leaving/rotation and re-share after a diary reset.
- App: "Invite my partner" creates the space and code in one tap; share link/copy; invite links survive sign-up/sign-in; join screen with clear accept/decline; couple header with "N days together"; Settings → Couple space (names, start date, leave). Remaining partner's key is renewed automatically after the other leaves.

### Added — Milestone 4 (photos)

- API: `/v1/media/uploads` (size-locked presigned PUTs to S3/R2, quota incl. pending uploads), `/v1/media/:id/complete`, `/v1/me/storage`; entries accept `mediaIds` and return signed ciphertext URLs; hourly sweep of abandoned/detached photos; purge and diary reset delete photo objects. 5 e2e tests against SeaweedFS with real ciphertext. CI starts SeaweedFS.
- App: add up to 10 photos per entry (library; camera on phones), resized to ≤ 2048 px with EXIF removed, encrypted per photo, uploaded two at a time with progress and retry; reorder/remove; thumbnails on cards; photo grid and full-screen viewer; storage usage in Settings.

### Fixed

- Web photo resizing produced a zero height when only one side was given.

### Added — Milestone 3 (personal diary)

- API: `/v1/entries` — create (client ids, idempotent retries), list with keyset pagination and date filters, drafts, calendar day counts, optimistic-concurrency updates, Recently deleted with restore/purge and a 30-day automatic purge; diary reset also deletes personal entries. 9 new e2e tests incl. an owner-vs-stranger access matrix.
- App: write/edit with mood and date picker, encrypted on-device autosave (survives offline, crashes and reloads), drafts screen ("not uploaded yet" + saved drafts), My Diary calendar with entry dots and month list, accent-insensitive on-device search, entry view, Recently deleted, recent entries on Home.

### Fixed

- Diary screens no longer loop requests (reads stopped signalling cache changes); a rate-limited or offline app start retries instead of signing the user out; rate-limit errors read "Too many requests" instead of "ThrottlerException".

### Added — Milestone 2 (diary encryption keys)

- `@limy/crypto`: X25519 identity keypair at setup, UMK verifier (proof of key knowledge), passphrase re-wrap, recovery-code regeneration, sealed boxes, passphrase strength assessment (EN + VI aware).
- API: `GET/PUT/PATCH/DELETE /v1/keys` storing only wrapped blobs; changes require the UMK verifier; reset requires a recent sign-in; `keysInitialized` on `/v1/me`. 8 new e2e tests that round-trip real ciphertext.
- App: "Lock your diary" onboarding with strength meter, recovery code card (copy / download), confirmation step; "Unlock your diary" on new devices (passphrase or recovery code, optional "remember on this browser"); Settings → Diary lock; reset when both secrets are lost. UMK kept in Keychain/Keystore (native) or encrypted in IndexedDB under a non-extractable key (web); wiped on sign-out.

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
