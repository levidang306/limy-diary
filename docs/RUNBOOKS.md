# Limy – Runbooks

Status: v0.1 · 2026-11-19 (Milestone 10). Operational procedures for the production setup in [DEPLOYMENT.md](DEPLOYMENT.md). Each runbook says **when** to use it, **what to do**, and **how to check** it worked. Keep this file next to the code so it changes with it.

Golden rules: nobody at Limy can read diaries, and nothing in here changes that — no runbook asks for user passphrases, recovery codes or diary keys. Every action taken in the admin dashboard is audited; prefer it over SQL.

---

## 1. Backups

### 1.1 One-time setup

1. **Key pair (on a founder's machine, not the server):**
   ```bash
   pnpm --filter @limy/api backup:keygen > limy-backup-key.txt
   ```
   Store the file offline in two places (password manager + printed copy in a safe place). Losing it makes every backup useless; leaking it exposes emails and metadata (diary content stays end-to-end encrypted either way).
2. **Backup bucket:** a separate R2 bucket (e.g. `limy-backups`) with its own API token limited to that bucket (Object Read & Write). Add a lifecycle rule: delete objects after 35 days. Optionally replicate to Backblaze B2.
3. **Server environment** (backup job only — the API itself doesn't need these):
   ```
   BACKUP_AGE_RECIPIENT=age1…              # public key line from the key file
   BACKUP_S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com
   BACKUP_S3_BUCKET=limy-backups
   BACKUP_S3_ACCESS_KEY_ID=…  BACKUP_S3_SECRET_ACCESS_KEY=…
   BACKUP_RETENTION_DAYS=30
   ```
   The API image ships the Postgres 16 client (`pg_dump` must match the server's major version; set `PG_DUMP`/`PG_RESTORE`/`PSQL` to a full command such as `docker exec -i limy-postgres-1 pg_dump` when running elsewhere).
4. **Schedule** nightly (e.g. 02:30 UTC) with cron or a systemd timer:
   ```
   30 2 * * * cd /srv/limy && docker compose run --rm api node scripts/backup/backup.mjs >> /var/log/limy-backup.log 2>&1
   ```
   Alert if the log has no `backup uploaded` line in the last 26 hours (Better Stack heartbeat).

### 1.2 What a backup is

`pg_dump --format=custom` streamed straight into age (X25519) and uploaded as `limy-db/YYYY/MM/DD/limy-<timestamp>.dump.age`. The plaintext dump never touches disk. Photos are **not** in it: they are already encrypted objects in R2 (protect them with R2's own durability; deleted photos are not recoverable by design).

### 1.3 Monthly restore drill (first Monday)

On a founder's machine with the key file and the backup bucket credentials:

```bash
BACKUP_DATABASE_URL=postgresql://…staging… \
pnpm --filter @limy/api backup:restore --identity limy-backup-key.txt --test --latest
```

It downloads the newest backup, **verifies the whole file** (age authenticates every chunk; a tampered or truncated file stops here), restores into a throwaway database `limy_restore_test`, checks migrations, the audit-log trigger and row counts, and drops it. Compare the printed counts with the admin Overview. Record the date and result in the ops log.

### 1.4 Restoring production

Use only when data is lost or corrupted (not for a single deleted entry — people have Recently deleted).

1. Announce: admin → Config → _Notice in the apps_ ("Limy is under maintenance…"), then stop the API (`docker compose stop api`) so nothing writes.
2. Restore into a **new** database, never over the live one:
   ```bash
   createdb limy_restored
   pnpm --filter @limy/api backup:restore --identity limy-backup-key.txt --latest \
     --target postgresql://limy:…@localhost:5432/limy_restored
   ```
3. Check it (counts in the admin Overview after pointing a staging API at it, or `psql`), then switch `DATABASE_URL` to `limy_restored`, run `prisma migrate deploy`, start the API.
4. Keep the old database for 7 days, then drop it.
5. Tell people what happened and the time window lost (everything after the backup). Their devices still hold the keys, so restored entries decrypt normally; entries written after the backup are gone unless a device still has a draft.

---

## 2. Deploy and roll back

- **Deploy** (DEPLOYMENT.md §2; the deploy workflow is still to be written with the production host): build the image from the repository root (`docker build -f apps/api/Dockerfile -t limy-api .`), push it, then on the server `docker compose pull api && docker compose run --rm api npx prisma migrate deploy && docker compose up -d api`. The container's health check uses `/v1/health/live`; confirm `/v1/health/ready` afterwards.
- **Roll back:** `docker compose up -d api` with the previous image tag. Migrations are forward-only: if a migration must be undone, write a new one; restore from backup only for data loss (1.4).
- **Check:** admin → System shows the new version/commit, database and object storage "Reachable", server-error rate near 0 %.

## 3. Incidents

| Symptom                                                     | First checks                                                                        | Fix                                                                                                                          |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| App says “Can’t reach Limy”                                 | `curl https://api.limy.app/v1/health/ready`; Cloudflare status; `docker compose ps` | Restart API; if `database: down`, see Postgres row                                                                           |
| Postgres down / disk full                                   | `docker compose logs postgres`; `df -h`                                             | Free disk (old logs, Docker images); never delete `pgdata`. Restore (1.4) only if data is corrupted                          |
| Photos don’t load or upload                                 | admin → System → object storage; R2 status page                                     | Wait for R2; uploads retry on the device. Check the R2 token hasn’t expired                                                  |
| Many 5xx                                                    | admin → System error rate; API logs by `requestId` from the user’s error message    | Roll back (§2)                                                                                                               |
| Push notifications stop                                     | Expo status; `EXPO_ACCESS_TOKEN`                                                    | Non-critical: content is in the app anyway                                                                                   |
| Account deletion stuck (`Deletion scheduled` past its date) | API logs for `Account purge failed`                                                 | Usually object storage; the hourly job retries. Fix storage, then wait an hour or restart the API (it runs 45 s after start) |

Post-incident: a short blameless note in the ops log — what happened, impact, timeline, what we change.

## 4. Security incidents

- **Suspected admin account compromise:** another super admin disables it (admin → Admins → Disable; sessions end at once), then Reset to issue a new enrolment link. Review its rows in the audit log.
- **All super admins locked out:** on the server, `pnpm --filter @limy/api admin:create --email … --name …` prints a new enrolment link (needs shell access, which is the point).
- **Leaked JWT signing key:** generate a new one (`pnpm --filter @limy/api keys:jwt`), deploy with a new `JWT_KEY_ID`; access tokens die within 15 minutes and apps refresh. For immediate effect, revoke all sessions (`UPDATE "Session" SET "revokedAt" = now() WHERE "revokedAt" IS NULL`) — everyone signs in again; diaries stay locked with their passphrases.
- **Leaked `ADMIN_TOTP_ENC_KEY`:** rotate the key, then Reset every admin (new authenticator for each). User data is not affected.
- **Leaked backup key:** create a new key pair (§1.1), switch `BACKUP_AGE_RECIPIENT`, delete old backups once a new one exists. Assess as a metadata/email exposure (diary content was never readable).
- **Database dump leaked:** emails, names and metadata are exposed; diary content, photos and keys are not readable (ENCRYPTION.md §4). Personal-data breach rules apply: notify the authority within 72 hours where GDPR applies, and tell people plainly what was and wasn’t exposed.

## 5. People’s requests

| Request                          | How                                                                                                                                                                                                   |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| “Delete my account” (by email)   | Prefer: ask them to use Settings → Delete account (immediate). If they can’t sign in: verify they control the address (reply from it), then admin → People → Schedule deletion (7-day grace, audited) |
| “Undo my deletion”               | Possible only for admin-scheduled deletions before the due date: super admin → Cancel deletion. Self-service deletions are immediate and final                                                        |
| Forgot diary passphrase          | Recovery code (Unlock → Use my recovery code). Without both, the diary can’t be recovered by anyone — they can reset the diary (keeps account, deletes unreadable personal entries)                   |
| Copy of their data (GDPR access) | Diary: Export (memory book). Account metadata: admin → People → their page; send it by email after verifying the address                                                                              |
| Safety report about a partner    | admin → Reports (Safety). Reply with resources; suspend only with clear abuse of the service. Never reveal anything to the partner                                                                    |

## 6. Routine

- Daily: glance at admin → Overview and Reports.
- Weekly: ZAP baseline results (GitHub Actions, `ZAP baseline`), dependency updates, backup log.
- Monthly: restore drill (§1.3), review admin accounts and audit log, check R2/B2 costs.
