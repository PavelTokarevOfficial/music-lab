-- Authentication users, refresh-token sessions, and per-user track lists.
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER');

CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- Tracks stay shared in the existing FavoriteTrack table; users reference
-- them through this list table.
CREATE TABLE "UserTrack" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserTrack_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");
CREATE UNIQUE INDEX "UserTrack_userId_trackId_key" ON "UserTrack"("userId", "trackId");
CREATE INDEX "UserTrack_userId_createdAt_idx" ON "UserTrack"("userId", "createdAt");
CREATE INDEX "UserTrack_trackId_idx" ON "UserTrack"("trackId");

ALTER TABLE "RefreshToken"
ADD CONSTRAINT "RefreshToken_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserTrack"
ADD CONSTRAINT "UserTrack_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserTrack"
ADD CONSTRAINT "UserTrack_trackId_fkey"
FOREIGN KEY ("trackId") REFERENCES "FavoriteTrack"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed accounts (passwords are intentionally stored as plain text for now).
INSERT INTO "User" ("id", "email", "password", "role", "updatedAt")
VALUES
    ('seed_admin', 'admin@gmail.com', 'admin', 'ADMIN', CURRENT_TIMESTAMP),
    ('seed_user', 'user@gmail.com', 'user', 'USER', CURRENT_TIMESTAMP)
ON CONFLICT ("email") DO NOTHING;

