-- CreateEnum
CREATE TYPE "PasswordActionPurpose" AS ENUM ('INITIAL_SETUP', 'PASSWORD_RESET');

-- CreateTable
CREATE TABLE "PasswordActionToken" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "purpose" "PasswordActionPurpose" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "invalidatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordActionToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PasswordActionToken_tokenHash_key" ON "PasswordActionToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordActionToken_userId_purpose_createdAt_idx" ON "PasswordActionToken"("userId", "purpose", "createdAt");

-- CreateIndex
CREATE INDEX "PasswordActionToken_expiresAt_idx" ON "PasswordActionToken"("expiresAt");

-- AddForeignKey
ALTER TABLE "PasswordActionToken" ADD CONSTRAINT "PasswordActionToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
