CREATE TYPE "CanteenOperatingMode" AS ENUM ('SCHEDULED', 'FORCE_OPEN', 'FORCE_CLOSED');

CREATE TABLE "CanteenSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "mode" "CanteenOperatingMode" NOT NULL DEFAULT 'SCHEDULED',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CanteenSettings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CanteenSettings_singleton_check" CHECK ("id" = 1)
);

INSERT INTO "CanteenSettings" ("id", "mode", "updatedAt")
VALUES (1, 'SCHEDULED', CURRENT_TIMESTAMP);
