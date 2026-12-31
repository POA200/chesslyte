-- CreateEnum
CREATE TYPE "FriendshipStatus" AS ENUM ('PENDING', 'ACCEPTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "lastSeenAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "UserSettings" ADD COLUMN     "allowFriendRequests" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "showOnlineStatus" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Game" ADD COLUMN     "blackLastSeenAt" TIMESTAMP(3),
ADD COLUMN     "blackReady" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "blackTimeMs" INTEGER,
ADD COLUMN     "drawOfferedBy" UUID,
ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "finalFen" VARCHAR(120),
ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pgn" TEXT,
ADD COLUMN     "rematchGameId" UUID,
ADD COLUMN     "rematchRequestedBy" UUID,
ADD COLUMN     "roomCode" VARCHAR(12),
ADD COLUMN     "spectatorCode" VARCHAR(64),
ADD COLUMN     "turnStartedAt" TIMESTAMP(3),
ADD COLUMN     "whiteLastSeenAt" TIMESTAMP(3),
ADD COLUMN     "whiteReady" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "whiteTimeMs" INTEGER;

-- CreateTable
CREATE TABLE "Friendship" (
    "id" UUID NOT NULL,
    "requesterId" UUID NOT NULL,
    "addresseeId" UUID NOT NULL,
    "status" "FriendshipStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Friendship_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Friendship_addresseeId_status_idx" ON "Friendship"("addresseeId", "status");

-- CreateIndex
CREATE INDEX "Friendship_requesterId_status_idx" ON "Friendship"("requesterId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Friendship_requesterId_addresseeId_key" ON "Friendship"("requesterId", "addresseeId");

-- CreateIndex
CREATE UNIQUE INDEX "Game_roomCode_key" ON "Game"("roomCode");

-- CreateIndex
CREATE UNIQUE INDEX "Game_spectatorCode_key" ON "Game"("spectatorCode");

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_addresseeId_fkey" FOREIGN KEY ("addresseeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

