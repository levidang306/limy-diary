# Limy – Deployment & Infrastructure

Status: **Proposed (v0.1, 2026-11-13)**. Prices are list prices as known at writing time — **re-check before buying**; VPS pricing in particular changed several times in 2025–26.

## 1. Environments

| Env        | Purpose                     | Hosting                                                         |
| ---------- | --------------------------- | --------------------------------------------------------------- |
| local      | dev                         | `docker compose` (Postgres, SeaweedFS S3, Mailpit) + `pnpm dev` |
| staging    | QA, beta testers, E2E tests | small VPS, separate DB & R2 bucket                              |
| production | users                       | VPS (or 2) + Cloudflare (DNS, CDN, R2, Pages)                   |

## 2. Production topology (MVP)

```
             Cloudflare (DNS, TLS, WAF basic, CDN)
     ┌──────────────┬───────────────────┬──────────────────────┐
 app.limy.app    admin.limy.app      api.limy.app          media (R2 signed URLs)
 (Pages: Expo     (Pages + Cloudflare  │                     R2 bucket: limy-media
  web static)      Access allow-list)  ▼
                                  VPS (2 vCPU / 4 GB)
                                  ├─ Caddy (TLS origin cert, reverse proxy)
                                  ├─ api (NestJS, Docker)
                                  └─ postgres 16 (Docker volume, not exposed)
                                        └─ nightly pg_dump | age → R2 backup bucket (+ B2 copy)
 Mobile apps → EAS Build → App Store / Play;   push → Expo Push Service → APNs/FCM
```

- Single API container is enough for thousands of couples (the API is I/O-light: crypto and image work happen on clients).
- Deploy: GitHub Actions → build image → push to GHCR → SSH `docker compose pull && prisma migrate deploy && up -d` with health-check gate; rollback = previous image tag.
- Expo web build and admin SPA are static → Cloudflare Pages (free).
- OTA JS updates via EAS Update for urgent mobile fixes (only non-native changes).

## 3. Cost estimate

### 3.1 Fixed / one-time

| Item                                                 | Cost                                       |
| ---------------------------------------------------- | ------------------------------------------ |
| Apple Developer Program                              | $99 / year                                 |
| Google Play developer account                        | $25 one-time                               |
| Domain (`.app`)                                      | ~$15–20 / year                             |
| External crypto/security review before public launch | $3k–8k one-time (optional but recommended) |

### 3.2 Monthly by stage

Assumptions: avg stored photo 350 KB + 40 KB thumb; an active couple adds ~40 photos/month (~16 MB/month, ~190 MB/year); text is negligible.

| Item                                                        | Beta (≤ 200 couples)    | Launch (≈ 2k active couples)            | Growth (≈ 20k active couples)           |
| ----------------------------------------------------------- | ----------------------- | --------------------------------------- | --------------------------------------- |
| VPS (Hetzner/OVH/DO class)                                  | $5–10 (1 box, API + DB) | $15–30 (API box + DB box or managed PG) | $60–150 (2 API + managed PG w/ replica) |
| Cloudflare R2 storage ($0.015/GB-mo, 10 GB free, $0 egress) | $0 (≈ 3 GB)             | ~$5 (≈ 380 GB after 1 yr)               | ~$55 (≈ 3.8 TB after 1 yr)              |
| R2 operations (Class A $4.50/M, B $0.36/M)                  | $0 (free tier)          | ~$1–3                                   | ~$10–25                                 |
| Backups (R2/B2)                                             | $0–1                    | $1–3                                    | $10–20                                  |
| Email (Resend/SES)                                          | $0 (free tier)          | $0–20                                   | $20–35                                  |
| Expo EAS (builds/updates)                                   | $0 (free tier)          | $0–19                                   | $19–99                                  |
| Push (Expo → APNs/FCM)                                      | $0                      | $0                                      | $0                                      |
| Error tracking (Sentry)                                     | $0                      | $0–26                                   | $26–80                                  |
| Cloudflare Pages/DNS/CDN                                    | $0                      | $0                                      | $0–20 (Pro plan optional)               |
| **Total / month**                                           | **≈ $5–15**             | **≈ $25–110**                           | **≈ $200–500**                          |

Takeaways: storage is the only cost that grows with usage and it's cheap thanks to on-device compression and zero egress; E2EE moves CPU-heavy work (image processing, PDF) to the client, keeping servers small. Biggest real costs are people time and an external security review.

### 3.3 Cost guardrails

- Per-user storage quota (2 GB free) enforced at presign time.
- Daily orphan-upload cleanup; 30-day purge of soft-deleted entries.
- Alert at 80 % of monthly budget (Cloudflare billing notifications + admin storage dashboard).

## 4. Configuration (env vars)

`DATABASE_URL`, `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEYS` (kid map), `GOOGLE_CLIENT_IDS`, `S3_ENDPOINT` (`https://<account>.r2.cloudflarestorage.com`), `S3_PUBLIC_ENDPOINT` (optional custom domain for signed URLs), `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE=false`, `STORAGE_QUOTA_BYTES`, `EMAIL_PROVIDER_KEY`, `EMAIL_FROM`, `APP_URL`, `ADMIN_URL`, `ADMIN_TOTP_ENC_KEY`, `SENTRY_DSN`, `EXPO_ACCESS_TOKEN`. Validated with Zod at boot; the API refuses to start on missing/invalid config.

### R2 bucket setup (production, once)

- Private bucket, no public access.
- CORS: allow `GET, PUT` from the app origins (`https://app.limy.app`), any headers, max-age 600.
- Lifecycle: none needed (the API deletes objects); enable bucket-level versioning only if backups require it.
- API token scoped to this bucket with Object Read & Write.

## 5. Operations

- Health checks: `/v1/health/ready` polled by UptimeRobot/Better Stack free tier.
- Logs: Docker JSON logs shipped to Better Stack/Grafana Cloud free tier (redacted, see SECURITY §8).
- Backups: nightly; monthly restore drill into staging.
- Runbooks: [RUNBOOKS.md](RUNBOOKS.md) — backups and restores, deploy/rollback, incidents, key rotation, people's requests.
