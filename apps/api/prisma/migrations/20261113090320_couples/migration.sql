-- CreateEnum
CREATE TYPE "CoupleStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "MemberRole" AS ENUM ('OWNER', 'MEMBER');

-- CreateEnum
CREATE TYPE "InviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED');

-- CreateTable
CREATE TABLE "CoupleSpace" (
    "id" UUID NOT NULL,
    "status" "CoupleStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdById" UUID NOT NULL,
    "cskVersion" INTEGER NOT NULL DEFAULT 1,
    "profileCipher" BYTEA,
    "needsKeyRotation" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "CoupleSpace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoupleMember" (
    "id" UUID NOT NULL,
    "coupleSpaceId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "MemberRole" NOT NULL,
    "wrappedCsk" BYTEA,
    "sealedCsk" BYTEA,
    "cskVersion" INTEGER NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "CoupleMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoupleInvite" (
    "id" UUID NOT NULL,
    "coupleSpaceId" UUID NOT NULL,
    "lookupId" VARCHAR(4) NOT NULL,
    "createdById" UUID NOT NULL,
    "cskVersion" INTEGER NOT NULL,
    "kdfSalt" BYTEA NOT NULL,
    "wrappedCsk" BYTEA,
    "proofHash" TEXT NOT NULL,
    "status" "InviteStatus" NOT NULL DEFAULT 'PENDING',
    "failedAttempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedById" UUID,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoupleInvite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoupleMember_coupleSpaceId_idx" ON "CoupleMember"("coupleSpaceId");

-- CreateIndex
CREATE INDEX "CoupleMember_userId_idx" ON "CoupleMember"("userId");

-- CreateIndex
CREATE INDEX "CoupleInvite_lookupId_status_idx" ON "CoupleInvite"("lookupId", "status");

-- CreateIndex
CREATE INDEX "CoupleInvite_coupleSpaceId_status_idx" ON "CoupleInvite"("coupleSpaceId", "status");

-- AddForeignKey
ALTER TABLE "Entry" ADD CONSTRAINT "Entry_coupleSpaceId_fkey" FOREIGN KEY ("coupleSpaceId") REFERENCES "CoupleSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoupleMember" ADD CONSTRAINT "CoupleMember_coupleSpaceId_fkey" FOREIGN KEY ("coupleSpaceId") REFERENCES "CoupleSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoupleMember" ADD CONSTRAINT "CoupleMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoupleInvite" ADD CONSTRAINT "CoupleInvite_coupleSpaceId_fkey" FOREIGN KEY ("coupleSpaceId") REFERENCES "CoupleSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One active couple space per user, and one live code per lookup id.
CREATE UNIQUE INDEX "CoupleMember_one_active_space_per_user" ON "CoupleMember"("userId") WHERE "leftAt" IS NULL;
CREATE UNIQUE INDEX "CoupleInvite_pending_lookup" ON "CoupleInvite"("lookupId") WHERE "status" = 'PENDING';
