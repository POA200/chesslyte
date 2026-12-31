-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('PUZZLE', 'PUZZLE_RUSH', 'PUZZLE_SURVIVAL', 'OPENING_PRACTICE', 'OPENING_TRAP', 'MIDDLEGAME_LESSON', 'ENDGAME_LESSON', 'CHECKMATE_EXERCISE', 'STYLE_EXERCISE', 'STYLE_ASSESSMENT', 'MULTIPLAYER_GAME', 'GAME_ANALYSIS');

-- CreateEnum
CREATE TYPE "ActivityModule" AS ENUM ('PUZZLES', 'OPENINGS', 'OPENING_TRAPS', 'MIDDLEGAME', 'ENDGAME', 'CHECKMATE_PATTERNS', 'CHESS_STYLES', 'MULTIPLAYER', 'ANALYSIS');

-- CreateEnum
CREATE TYPE "ActivityResult" AS ENUM ('SUCCESS', 'FAILURE', 'DRAW');

-- CreateEnum
CREATE TYPE "ProfileVisibility" AS ENUM ('PUBLIC', 'FRIENDS', 'PRIVATE');

-- CreateEnum
CREATE TYPE "GameVisibility" AS ENUM ('PUBLIC', 'FRIENDS', 'PRIVATE');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('FRIEND_REQUEST', 'FRIEND_ACCEPTED', 'GAME_INVITATION', 'REMATCH_REQUEST', 'ACHIEVEMENT', 'TRAINING_MILESTONE', 'DAILY_REMINDER');

-- AlterTable
ALTER TABLE "UserSettings" ADD COLUMN     "aiHistoryEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "gameVisibility" "GameVisibility" NOT NULL DEFAULT 'PUBLIC',
ADD COLUMN     "profileVisibility" "ProfileVisibility" NOT NULL DEFAULT 'PUBLIC';

-- AlterTable
ALTER TABLE "DailyActivity" ADD COLUMN     "activityCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "qualified" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "StreakHistory" ADD COLUMN     "length" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "UserStatistics" ADD COLUMN     "currentStreak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastActivityDate" DATE,
ADD COLUMN     "longestStreak" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ActivityEvent" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "ActivityType" NOT NULL,
    "module" "ActivityModule" NOT NULL,
    "result" "ActivityResult" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "localDate" DATE NOT NULL,
    "durationSeconds" INTEGER,
    "sourceId" VARCHAR(80),
    "sourceLabel" VARCHAR(160),
    "xpAwarded" INTEGER NOT NULL DEFAULT 0,
    "qualified" BOOLEAN NOT NULL DEFAULT false,
    "eventKey" VARCHAR(160),
    "xpKey" VARCHAR(160),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "body" VARCHAR(500) NOT NULL,
    "href" VARCHAR(300),
    "metadata" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ActivityEvent_userId_occurredAt_idx" ON "ActivityEvent"("userId", "occurredAt");

-- CreateIndex
CREATE INDEX "ActivityEvent_userId_localDate_idx" ON "ActivityEvent"("userId", "localDate");

-- CreateIndex
CREATE INDEX "ActivityEvent_userId_type_idx" ON "ActivityEvent"("userId", "type");

-- CreateIndex
CREATE INDEX "ActivityEvent_module_occurredAt_idx" ON "ActivityEvent"("module", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "ActivityEvent_userId_eventKey_key" ON "ActivityEvent"("userId", "eventKey");

-- CreateIndex
CREATE UNIQUE INDEX "ActivityEvent_userId_xpKey_key" ON "ActivityEvent"("userId", "xpKey");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "ActivityEvent" ADD CONSTRAINT "ActivityEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
