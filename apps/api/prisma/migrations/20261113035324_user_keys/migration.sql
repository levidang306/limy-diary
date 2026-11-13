-- CreateTable
CREATE TABLE "UserKeys" (
    "userId" UUID NOT NULL,
    "suite" INTEGER NOT NULL DEFAULT 1,
    "umkVersion" INTEGER NOT NULL DEFAULT 1,
    "kdfSalt" BYTEA NOT NULL,
    "kdfOpsLimit" INTEGER NOT NULL,
    "kdfMemLimit" INTEGER NOT NULL,
    "umkWrappedByPass" BYTEA NOT NULL,
    "umkWrappedByRecovery" BYTEA NOT NULL,
    "publicKey" BYTEA NOT NULL,
    "privateKeyWrapped" BYTEA NOT NULL,
    "umkVerifierHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserKeys_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "UserKeys" ADD CONSTRAINT "UserKeys_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
