-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('PHOTO', 'AUDIO', 'AVATAR');
CREATE TYPE "MilestoneKind" AS ENUM ('REUNION', 'ANNIVERSARY', 'BIRTHDAY', 'CUSTOM');
CREATE TYPE "MilestoneRecurrence" AS ENUM ('ONCE', 'YEARLY');
CREATE TYPE "BucketStatus" AS ENUM ('OPEN', 'DONE');

-- AlterTable User (encrypted couple avatar)
ALTER TABLE "User"
  ADD COLUMN "avatarMediaId" UUID,
  ADD COLUMN "avatarKeyPersonal" BYTEA,
  ADD COLUMN "avatarKeyShared" BYTEA,
  ADD COLUMN "avatarCskVersion" INTEGER;

CREATE UNIQUE INDEX "User_avatarMediaId_key" ON "User"("avatarMediaId");

-- AlterTable Media (support AUDIO voice notes and AVATAR portraits)
ALTER TABLE "Media"
  ADD COLUMN "kind" "MediaKind" NOT NULL DEFAULT 'PHOTO',
  ADD COLUMN "durationMs" INTEGER;

CREATE INDEX "Media_kind_status_idx" ON "Media"("kind", "status");

ALTER TABLE "User"
  ADD CONSTRAINT "User_avatarMediaId_fkey" FOREIGN KEY ("avatarMediaId") REFERENCES "Media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable EntryPerspective (both-sides shared memories)
CREATE TABLE "EntryPerspective" (
  "id" UUID NOT NULL,
  "entryId" UUID NOT NULL,
  "authorId" UUID NOT NULL,
  "ciphertext" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EntryPerspective_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EntryPerspective_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "Entry"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EntryPerspective_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "EntryPerspective_entryId_authorId_key" ON "EntryPerspective"("entryId", "authorId");
CREATE INDEX "EntryPerspective_entryId_idx" ON "EntryPerspective"("entryId");

-- CreateTable CouplePromptAnswer (mutual daily questions with reveal gate)
CREATE TABLE "CouplePromptAnswer" (
  "id" UUID NOT NULL,
  "coupleSpaceId" UUID NOT NULL,
  "promptDate" DATE NOT NULL,
  "promptId" VARCHAR(64) NOT NULL,
  "authorId" UUID NOT NULL,
  "ciphertext" BYTEA NOT NULL,
  "cskVersion" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CouplePromptAnswer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CouplePromptAnswer_coupleSpaceId_fkey" FOREIGN KEY ("coupleSpaceId") REFERENCES "CoupleSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CouplePromptAnswer_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CouplePromptAnswer_coupleSpaceId_promptDate_authorId_key" ON "CouplePromptAnswer"("coupleSpaceId", "promptDate", "authorId");
CREATE INDEX "CouplePromptAnswer_coupleSpaceId_promptDate_idx" ON "CouplePromptAnswer"("coupleSpaceId", "promptDate" DESC);

-- CreateTable CouplePulse (live mood & timezone pulse)
CREATE TABLE "CouplePulse" (
  "coupleSpaceId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "ciphertext" BYTEA NOT NULL,
  "cskVersion" INTEGER NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CouplePulse_pkey" PRIMARY KEY ("coupleSpaceId", "userId"),
  CONSTRAINT "CouplePulse_coupleSpaceId_fkey" FOREIGN KEY ("coupleSpaceId") REFERENCES "CoupleSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CouplePulse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable LoveNote
CREATE TABLE "LoveNote" (
  "id" UUID NOT NULL,
  "coupleSpaceId" UUID NOT NULL,
  "authorId" UUID NOT NULL,
  "ciphertext" BYTEA NOT NULL,
  "cskVersion" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "seenAt" TIMESTAMP(3),
  CONSTRAINT "LoveNote_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LoveNote_coupleSpaceId_fkey" FOREIGN KEY ("coupleSpaceId") REFERENCES "CoupleSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "LoveNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "LoveNote_coupleSpaceId_createdAt_idx" ON "LoveNote"("coupleSpaceId", "createdAt" DESC);

-- CreateTable CoupleMilestone
CREATE TABLE "CoupleMilestone" (
  "id" UUID NOT NULL,
  "coupleSpaceId" UUID NOT NULL,
  "createdById" UUID NOT NULL,
  "kind" "MilestoneKind" NOT NULL DEFAULT 'CUSTOM',
  "targetDate" DATE NOT NULL,
  "recurrence" "MilestoneRecurrence" NOT NULL DEFAULT 'ONCE',
  "pinned" BOOLEAN NOT NULL DEFAULT false,
  "ciphertext" BYTEA NOT NULL,
  "cskVersion" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleMilestone_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CoupleMilestone_coupleSpaceId_fkey" FOREIGN KEY ("coupleSpaceId") REFERENCES "CoupleSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CoupleMilestone_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CoupleMilestone_coupleSpaceId_pinned_targetDate_idx" ON "CoupleMilestone"("coupleSpaceId", "pinned", "targetDate");

-- CreateTable CoupleBucketItem
CREATE TABLE "CoupleBucketItem" (
  "id" UUID NOT NULL,
  "coupleSpaceId" UUID NOT NULL,
  "createdById" UUID NOT NULL,
  "status" "BucketStatus" NOT NULL DEFAULT 'OPEN',
  "completedAt" TIMESTAMP(3),
  "linkedEntryId" UUID,
  "ciphertext" BYTEA NOT NULL,
  "cskVersion" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CoupleBucketItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CoupleBucketItem_coupleSpaceId_fkey" FOREIGN KEY ("coupleSpaceId") REFERENCES "CoupleSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CoupleBucketItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CoupleBucketItem_coupleSpaceId_status_createdAt_idx" ON "CoupleBucketItem"("coupleSpaceId", "status", "createdAt" DESC);

-- CreateTable TimeCapsule
CREATE TABLE "TimeCapsule" (
  "id" UUID NOT NULL,
  "authorId" UUID NOT NULL,
  "scope" "EntryScope" NOT NULL,
  "coupleSpaceId" UUID,
  "unlockOn" DATE NOT NULL,
  "openedAt" TIMESTAMP(3),
  "hintCipher" BYTEA,
  "ciphertext" BYTEA NOT NULL,
  "wrappedDek" BYTEA NOT NULL,
  "wrapKeyVersion" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TimeCapsule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TimeCapsule_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TimeCapsule_coupleSpaceId_fkey" FOREIGN KEY ("coupleSpaceId") REFERENCES "CoupleSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TimeCapsule_scope_space_check" CHECK (("scope" = 'SHARED' AND "coupleSpaceId" IS NOT NULL) OR ("scope" = 'PERSONAL' AND "coupleSpaceId" IS NULL))
);
CREATE INDEX "TimeCapsule_authorId_scope_unlockOn_idx" ON "TimeCapsule"("authorId", "scope", "unlockOn");
CREATE INDEX "TimeCapsule_coupleSpaceId_unlockOn_idx" ON "TimeCapsule"("coupleSpaceId", "unlockOn");
