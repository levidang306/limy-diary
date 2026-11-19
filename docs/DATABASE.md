# Limy – Database Schema & Permission Model

Status: **Proposed (v0.1, 2026-11-13)**. PostgreSQL 16+ via Prisma. IDs are UUIDv7 (time-ordered, non-guessable enough when combined with authz; never rely on secrecy of IDs).

Ciphertext columns (`bytea`) are opaque to the server — see [ENCRYPTION.md](ENCRYPTION.md).

## 1. Entity overview

```
User 1─* OAuthAccount
User 1─* Session
User 1─* AuthToken (email verify / password reset)
User 1─1 UserKeys (wrapped key blobs)
User 1─* PushDevice
User *─* CoupleSpace  via CoupleMember (max 2 active, max 1 active space per user)
CoupleSpace 1─* CoupleInvite
User 1─* Entry (author)    Entry *─0..1 CoupleSpace (shared entries)
Entry 1─* Media
Entry 1─* Reaction, Comment
User 1─* Report (reporter)
AdminUser 1─* AdminAuditLog
AppConfig (key/value)
```

## 2. Prisma schema (draft)

```prisma
enum UserStatus   { ACTIVE SUSPENDED PENDING_DELETION DELETED }
enum AuthProvider { GOOGLE }
enum TokenType    { EMAIL_VERIFY PASSWORD_RESET }
enum Platform     { IOS ANDROID WEB }
enum CoupleStatus { ACTIVE ARCHIVED }
enum MemberRole   { OWNER MEMBER }
enum InviteStatus { PENDING ACCEPTED DECLINED REVOKED EXPIRED }
enum EntryScope   { PERSONAL SHARED }
enum EntryStatus  { DRAFT PUBLISHED }
enum MediaStatus  { PENDING READY DELETED }
enum ReportStatus { OPEN IN_REVIEW RESOLVED DISMISSED }
enum AdminRole    { SUPER_ADMIN SUPPORT ANALYST }

model User {
  id              String     @id @db.Uuid
  email           String     @unique @db.Citext
  emailVerifiedAt DateTime?
  passwordHash    String?    // Argon2id; null for Google-only accounts
  displayName     String     @db.VarChar(50)
  avatarMediaKey  String?    // avatar is NOT E2EE (shown to partner pre-join & in push)
  locale          String     @default("en")
  timezone        String     @default("UTC")
  status          UserStatus @default(ACTIVE)
  plan            String     @default("FREE")
  storageBytes    BigInt     @default(0)    // denormalised, updated in same tx as media rows
  createdAt       DateTime   @default(now())
  updatedAt       DateTime   @updatedAt
  deletedAt       DateTime?
  oauthAccounts   OAuthAccount[]
  sessions        Session[]
  keys            UserKeys?
  memberships     CoupleMember[]
  entries         Entry[]
}

model OAuthAccount {
  id                String       @id @db.Uuid
  userId            String       @db.Uuid
  provider          AuthProvider
  providerAccountId String
  createdAt         DateTime     @default(now())
  user              User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([provider, providerAccountId])
}

model Session {
  id               String    @id @db.Uuid
  userId           String    @db.Uuid
  familyId         String    @db.Uuid      // refresh-token rotation family; reuse ⇒ revoke family
  refreshTokenHash String    @unique       // SHA-256 of opaque token
  platform         Platform
  deviceName       String?   @db.VarChar(100)
  ipHash           String?                 // hashed, for "new login" alerts without storing raw IP
  createdAt        DateTime  @default(now())
  lastUsedAt       DateTime  @default(now())
  expiresAt        DateTime
  revokedAt        DateTime?
  user             User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}

model AuthToken {
  id        String    @id @db.Uuid
  userId    String    @db.Uuid
  type      TokenType
  tokenHash String    @unique
  expiresAt DateTime
  usedAt    DateTime?
  createdAt DateTime  @default(now())
  @@index([userId, type])
}

model UserKeys {
  userId               String   @id @db.Uuid
  suite                Int      @default(1)
  kdfSalt              Bytes
  kdfOpsLimit          Int
  kdfMemLimit          Int
  umkWrappedByPass     Bytes    // AEAD(PWK, UMK)
  umkWrappedByRecovery Bytes    // AEAD(RWK, UMK)
  publicKey            Bytes    // X25519
  privateKeyWrapped    Bytes    // AEAD(UMK, sk)
  umkVersion           Int      @default(1)
  updatedAt            DateTime @updatedAt
  user                 User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model PushDevice {
  id         String   @id @db.Uuid
  userId     String   @db.Uuid
  expoToken  String   @unique
  platform   Platform
  createdAt  DateTime @default(now())
  lastSeenAt DateTime @default(now())
  @@index([userId])
}

model CoupleSpace {
  id               String       @id @db.Uuid
  status           CoupleStatus @default(ACTIVE)
  createdById      String       @db.Uuid
  cskVersion       Int          @default(1)
  profileCipher    Bytes?       // AEAD(CSK): { startDate, title, ... }
  createdAt        DateTime     @default(now())
  archivedAt       DateTime?
  members          CoupleMember[]
  invites          CoupleInvite[]
  entries          Entry[]
}

model CoupleMember {
  id            String     @id @db.Uuid
  coupleSpaceId String     @db.Uuid
  userId        String     @db.Uuid
  role          MemberRole
  wrappedCsk    Bytes      // AEAD(member UMK, CSK)
  cskVersion    Int
  joinedAt      DateTime   @default(now())
  leftAt        DateTime?
  coupleSpace   CoupleSpace @relation(fields: [coupleSpaceId], references: [id])
  user          User        @relation(fields: [userId], references: [id])
  @@index([coupleSpaceId])
  // Raw SQL migration: CREATE UNIQUE INDEX one_active_space_per_user ON "CoupleMember"("userId") WHERE "leftAt" IS NULL;
}

model CoupleInvite {
  id             String       @id @db.Uuid
  coupleSpaceId  String       @db.Uuid
  lookupId       String       @unique      // short id from link/code; secret part never sent
  createdById    String       @db.Uuid
  wrappedCsk     Bytes?       // AEAD(IWK, CSK); nulled after accept/decline/expiry
  kdfSalt        Bytes
  status         InviteStatus @default(PENDING)
  failedAttempts Int          @default(0)  // lock invite after N bad accepts
  expiresAt      DateTime
  respondedById  String?      @db.Uuid
  respondedAt    DateTime?
  createdAt      DateTime     @default(now())
  coupleSpace    CoupleSpace  @relation(fields: [coupleSpaceId], references: [id], onDelete: Cascade)
}

model Entry {
  id            String      @id @db.Uuid
  authorId      String      @db.Uuid
  scope         EntryScope
  coupleSpaceId String?     @db.Uuid    // required iff scope = SHARED (CHECK constraint)
  status        EntryStatus @default(PUBLISHED)
  occurredOn    DateTime    @db.Date    // plaintext metadata for timeline
  suite         Int         @default(1)
  ciphertext    Bytes                   // sealed blob (suite‖nonce‖ct): AEAD(DEK, {title?, body, mood, media:[{id,w,h,caption}]})
  wrappedDek    Bytes                   // AEAD(UMK or CSK, DEK)
  wrapKeyVersion Int                    // umkVersion or cskVersion
  revision      Int         @default(1) // optimistic concurrency
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt
  deletedAt     DateTime?               // soft delete, purged after 30 days
  author        User        @relation(fields: [authorId], references: [id])
  coupleSpace   CoupleSpace? @relation(fields: [coupleSpaceId], references: [id])
  media         Media[]
  reactions     Reaction[]
  comments      Comment[]
  @@index([authorId, scope, occurredOn(sort: Desc)])
  @@index([coupleSpaceId, occurredOn(sort: Desc)])
}

model Media {
  id          String      @id @db.Uuid
  ownerId     String      @db.Uuid
  entryId     String?     @db.Uuid     // null while PENDING (uploaded, not yet attached)
  objectKey   String      @unique      // r2: m/<random>
  thumbKey    String      @unique
  byteSize    Int
  thumbSize   Int
  status      MediaStatus @default(PENDING)
  position    Int         @default(0)
  createdAt   DateTime    @default(now())
  entry       Entry?      @relation(fields: [entryId], references: [id])
  @@index([entryId])
  @@index([ownerId, status])
}

model Reaction {
  id        String   @id @db.Uuid
  entryId   String   @db.Uuid
  userId    String   @db.Uuid
  kind      String   @db.VarChar(16)   // enum-ish: heart, hug, laugh, wow, cry
  createdAt DateTime @default(now())
  entry     Entry    @relation(fields: [entryId], references: [id], onDelete: Cascade)
  @@unique([entryId, userId, kind])
}

model Comment {
  id         String    @id @db.Uuid
  entryId    String    @db.Uuid
  authorId   String    @db.Uuid
  ciphertext Bytes     // sealed blob: AEAD(entry DEK, text)
  createdAt  DateTime  @default(now())
  editedAt   DateTime?
  deletedAt  DateTime?
  entry      Entry     @relation(fields: [entryId], references: [id], onDelete: Cascade)
  @@index([entryId, createdAt])
}

model Report {
  id          String       @id @default(uuid(7)) @db.Uuid
  reporterId  String       @db.Uuid
  targetType  String       // APP | PARTNER (CHECK constraint)
  targetId    String?      @db.Uuid   // the reporter's partner, resolved server-side
  reason      String       // BUG | ACCOUNT | SAFETY | PRIVACY | OTHER (CHECK constraint)
  details     String       @db.VarChar(2000)  // user-written, sent knowingly as plaintext
  status      ReportStatus @default(OPEN)
  adminNote   String?      @db.VarChar(1000)
  handledById String?      @db.Uuid
  createdAt   DateTime     @default(now())
  resolvedAt  DateTime?
}

model AdminUser {
  id              String    @id @default(uuid(7)) @db.Uuid
  email           String    @unique @db.Citext
  displayName     String    @db.VarChar(50)
  passwordHash    String?   // null until enrolment is finished
  totpSecret      Bytes?    // AES-256-GCM with ADMIN_TOTP_ENC_KEY (server secret, NOT user data)
  totpLastStep    Int?      // last accepted TOTP step (no code reuse)
  role            AdminRole
  enrollTokenHash String?   @unique   // one-time invite/reset link, 72 h
  enrollExpiresAt DateTime?
  disabledAt      DateTime?
  lastLoginAt     DateTime?
  createdById     String?   @db.Uuid
  createdAt       DateTime  @default(now())
}

model AdminSession {
  id         String    @id @default(uuid(7)) @db.Uuid
  adminId    String    @db.Uuid
  tokenHash  String    @unique   // SHA-256 of the HttpOnly cookie token
  createdAt  DateTime  @default(now())
  lastUsedAt DateTime  @default(now())   // 30 min idle timeout
  expiresAt  DateTime                     // 12 h absolute
  revokedAt  DateTime?
}

model AdminAuditLog {
  id         BigInt   @id @default(autoincrement())
  adminId    String   @db.Uuid
  action     String   // e.g. user.suspend, config.update, admin.login_failed
  targetType String?
  targetId   String?
  metadata   Json?    // reasons, before/after values — never secrets or content
  ipHash     String?  // HMAC of the IP
  createdAt  DateTime @default(now())
  @@index([adminId, createdAt])
  // Append-only: a trigger rejects UPDATE and DELETE
}

model AppConfig {
  key         String   @id
  value       Json
  updatedById String?  @db.Uuid
  updatedAt   DateTime @updatedAt
}
```

Raw-SQL additions in migrations: `citext` extension, `CHECK ((scope = 'SHARED') = ("coupleSpaceId" IS NOT NULL))`, partial unique index for one active membership, append-only trigger on `"AdminAuditLog"` (rejects UPDATE/DELETE for any role), CHECKs on `Report.targetType`/`reason`.

## 3. Permission model

### 3.1 Actors

- **User** (authenticated via user JWT) — never has any admin capability.
- **Admin** (authenticated via separate admin JWT audience + TOTP) with role:

| Capability                                                   | SUPER_ADMIN | SUPPORT |       ANALYST       |
| ------------------------------------------------------------ | :---------: | :-----: | :-----------------: |
| View user metadata (email, status, created, storage, counts) |      ✓      |    ✓    | – (aggregates only) |
| Suspend / reactivate user                                    |      ✓      |    ✓    |          –          |
| Delete user (GDPR)                                           |      ✓      |    –    |          –          |
| View couple metadata (member ids, created, entry count)      |      ✓      |    ✓    |          –          |
| Manage reports                                               |      ✓      |    ✓    |          –          |
| Analytics & system health                                    |      ✓      |    ✓    |          ✓          |
| Config management                                            |      ✓      |    –    |          –          |
| Manage admins                                                |      ✓      |    –    |          –          |
| Read audit log                                               |      ✓      |    –    |          –          |
| **Read diary content / ciphertext / key blobs**              |    **✗**    |  **✗**  |        **✗**        |

Every admin mutation writes an `AdminAuditLog` row in the same transaction (enforced by `apps/api/test/admin.e2e-spec.ts`, which lists every non-GET admin route). `User.deletionRequestedAt` records when deletion was scheduled; the purge job arrives with account deletion in M10.

### 3.2 User-level rules (enforced in `AccessPolicy`, tested in an IDOR matrix)

| Resource                 | Read                                                         | Create                             | Update                             | Delete                                                     |
| ------------------------ | ------------------------------------------------------------ | ---------------------------------- | ---------------------------------- | ---------------------------------------------------------- |
| Personal entry           | author only                                                  | self                               | author                             | author                                                     |
| Shared entry             | active members of its couple space                           | active member                      | author                             | author (partner may _hide_ for themselves — P2)            |
| Draft (any scope)        | author only                                                  | self                               | author                             | author                                                     |
| Media                    | same as parent entry; pending media: owner only              | self (quota)                       | –                                  | owner (via entry edit)                                     |
| Reaction                 | members                                                      | members                            | –                                  | own reaction                                               |
| Comment                  | members                                                      | members                            | author                             | author; entry author may delete any comment on their entry |
| Couple profile           | members                                                      | creator                            | members                            | –                                                          |
| Couple invite            | creator; invitee by lookupId (sees inviter name/avatar only) | member while space has < 2 members | –                                  | creator (revoke)                                           |
| Member key (wrapped CSK) | that member only                                             | that member                        | that member                        | that member                                                |
| UserKeys                 | self only (rate-limited)                                     | self (once)                        | self (passphrase change, rotation) | account deletion                                           |
| Profile (name, avatar)   | self, partner, pending invitee                               | –                                  | self                               | –                                                          |

Global rules:

- Suspended users: read-only export allowed for 30 days, no writes. Deleted users: hard-deleted after 30-day grace (entries, media objects, keys); shared entries authored by them are removed from the space (partner is warned in-app beforehand).
- A former member (`leftAt` set) has **no** access to the space's resources.
- Every list endpoint filters by actor in the SQL `WHERE` — never "fetch then filter".

## 4. Indexing & query patterns

- Timeline (personal): `WHERE authorId=$me AND scope='PERSONAL' AND deletedAt IS NULL AND occurredOn BETWEEN …` → index `(authorId, scope, occurredOn DESC)`.
- Timeline (shared): `WHERE coupleSpaceId=$space AND status='PUBLISHED' …` → `(coupleSpaceId, occurredOn DESC)`.
- Keyset pagination on `(occurredOn, id)`; page size 30.
- Month/year overviews: `GROUP BY date_trunc('month', occurredOn)` returning counts only (client fetches thumbnails lazily).

## 5. Data lifecycle

- Soft-deleted entries purged after 30 days (daily job) with their R2 objects.
- `PENDING` media older than 24 h deleted (orphan cleanup).
- Expired invites have `wrappedCsk` nulled immediately on expiry check.
- Sessions expire after 60 days idle; auth tokens after 30 min (reset) / 24 h (verify).

## 6. Migrations

Prisma Migrate, one migration per PR, reviewed SQL committed. Production deploy runs `prisma migrate deploy` before the new API container starts. Destructive changes use expand → migrate → contract across two releases.
