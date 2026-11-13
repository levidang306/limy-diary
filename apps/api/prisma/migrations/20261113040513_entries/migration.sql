-- CreateEnum
CREATE TYPE "EntryScope" AS ENUM ('PERSONAL', 'SHARED');

-- CreateEnum
CREATE TYPE "EntryStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateTable
CREATE TABLE "Entry" (
    "id" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "scope" "EntryScope" NOT NULL,
    "coupleSpaceId" UUID,
    "status" "EntryStatus" NOT NULL DEFAULT 'PUBLISHED',
    "occurredOn" DATE NOT NULL,
    "ciphertext" BYTEA NOT NULL,
    "wrappedDek" BYTEA NOT NULL,
    "wrapKeyVersion" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Entry_authorId_scope_status_occurredOn_id_idx" ON "Entry"("authorId", "scope", "status", "occurredOn" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Entry_deletedAt_idx" ON "Entry"("deletedAt");

-- AddForeignKey
ALTER TABLE "Entry" ADD CONSTRAINT "Entry_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Shared entries must belong to a couple space; personal entries never do.
ALTER TABLE "Entry" ADD CONSTRAINT "Entry_scope_couple_check"
  CHECK (("scope" = 'SHARED') = ("coupleSpaceId" IS NOT NULL));
