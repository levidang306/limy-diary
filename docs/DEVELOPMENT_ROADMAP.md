# Limy – Development Roadmap

Status: v0.1 · 2026-11-13. Estimates assume one full-time developer; treat them as ±30 %. Every milestone ends with: tests green in CI, a demo on iOS + Android + web, docs/CHANGELOG updated, and an explicit go/no-go before the next one.

## Status

| Milestone | State                                       | Notes                                                                                                                                                                                                       |
| --------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0        | ✅ Done, except the native device benchmark | Web + Node crypto verified; iOS/Android dev builds pending (no Xcode/Android SDK on the dev machine) — see ENCRYPTION.md §12                                                                                |
| M1        | ✅ Done (API + web verified in browser)     | Email/password, verification, reset, change, sessions/devices, rate limits, Google on the API. Deferred: Google button in the app (needs your OAuth client IDs), avatar upload → M4, account deletion → M10 |
| M2        | ✅ Done (API + web verified in browser)     | Diary passphrase, recovery code, unlock on new device, change passphrase / new code, lock device, reset. Native device check pending (same as M0)                                                           |
| M3        | ✅ Done (API + web verified in browser)     | Write/edit/delete, mood, date, drafts (encrypted on-device autosave + synced), calendar, on-device search, Recently deleted                                                                                 |
| M4        | Next                                        | Photos                                                                                                                                                                                                      |

## Ordering rationale

The prompt's priority list is kept, with two dependency-driven changes:

1. **Crypto core comes before any diary feature** — encrypted entries can't be written without keys, and it is the highest technical risk, so it is de-risked first (spike in M0).
2. **Personal diary before couple space** — single-user value can be tested before pairing exists, and couple space depends on keys + invites anyway. Photos come right after personal diary so both diaries ship with photos.

## Milestones

| #       | Milestone                 | Scope                                                                                                                                                                                                                                                                             | Exit criteria                                                                                                 | Est.   |
| ------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------ |
| **M0**  | Foundation + crypto spike | pnpm/Turborepo monorepo, TS/ESLint/Prettier, CI, `docker compose` (PG, S3, Mailpit), NestJS skeleton + health + Prisma, Expo app skeleton with tabs on iOS/Android/web, design tokens, **spike: `react-native-libsodium` + Argon2id benchmark on a low-end Android, iOS and web** | App boots on 3 platforms; API health green; CI runs lint/typecheck/tests; Argon2id params chosen with numbers | 1 wk   |
| **M1**  | Authentication            | Signup/login/logout, email verification, password reset, Google Sign-In (web + native), sessions & device list, profile & avatar, auth screens                                                                                                                                    | Auth integration tests + rate limits; works on 3 platforms                                                    | 2 wk   |
| **M2**  | E2EE key setup            | `@limy/crypto` (wrap/unwrap, AEAD, KDF — primitives landed in M0) with test vectors; passphrase + recovery onboarding; unlock on new device; passphrase change                                                                                                                    | Test vectors pass on Node/iOS/Android/web; tamper tests; ENCRYPTION.md approved                               | 1.5 wk |
| **M3**  | Personal diary            | Create/edit/delete, mood, date, drafts (local + synced), calendar browse, on-device search, recently deleted                                                                                                                                                                      | IDOR matrix for entries; offline draft never lost                                                             | 2 wk   |
| **M4**  | Photos                    | Picker/camera, compress, strip EXIF, encrypt, presigned upload w/ retry, thumbnails, gallery viewer, quota                                                                                                                                                                        | 10 photos upload on 3G profile; quota enforced; orphan cleanup                                                | 1.5 wk |
| **M5**  | Couple space              | Create space, invite link/code w/ key hand-off, accept/decline, couple header + days together, leave + CSK rotation, push token registration                                                                                                                                      | Two real devices pair in < 2 min; stranger cannot access space (tests)                                        | 1.5 wk |
| **M6**  | Shared diary              | Shared entries, share/unshare personal entry, reactions, comments, push notifications                                                                                                                                                                                             | Partner-isolation tests for personal entries; notifications contain no content                                | 2 wk   |
| **M7**  | Memory timeline           | Day/month/year views, filters Mine/Ours/All, jump-to-date, collage tiles                                                                                                                                                                                                          | 1,000-entry account scrolls smoothly on mid-range Android                                                     | 1 wk   |
| **M8**  | PDF export                | `@limy/pdf` with 2 templates, all export types, customisation, client generation on web + mobile                                                                                                                                                                                  | 200-entry / 150-photo book generates < 60 s on mid-range phone without OOM                                    | 2 wk   |
| **M9**  | Admin dashboard           | Admin auth + TOTP, RBAC, users, couples, reports, stats, storage, health, config, audit log                                                                                                                                                                                       | Forbidden-field contract test; every mutation audited                                                         | 1.5 wk |
| **M10** | Hardening & beta launch   | Accessibility pass, i18n (EN/VI), performance pass, ZAP scan, pentest/crypto review, privacy policy, store listings, TestFlight/Play closed testing, backups & runbooks                                                                                                           | Crash-free ≥ 99.5 % in beta; no open high-severity findings                                                   | 2 wk   |

**Total ≈ 18 weeks** to a closed beta. Web app ships alongside mobile at every milestone (same Expo codebase), so items 9–10 of the original priority list are continuous rather than separate phases.

## After the MVP (evidence-driven)

Candidates are evaluated in [MARKET_RESEARCH.md](MARKET_RESEARCH.md). Nothing below is committed until beta data supports it. Gate for each: a measurable hypothesis (e.g. "widgets raise W4 retention by 5 pts").

## Phase 5 – Market validation plan

- Recruit 30–50 couples (friends-of-friends, r/LongDistance, Vietnamese couple communities) for a closed beta.
- Instrument the funnel: signup → passphrase → invite sent → invite accepted → first shared entry → W1/W4 retention → first export.
- 10 moderated usability sessions (5 couples) focused on onboarding (passphrase step!) and first shared entry.
- In-app 1-question surveys at day 7 and 30; exit survey on account deletion.
- Decide next features only from this data.
