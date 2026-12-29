-- CreateEnum
CREATE TYPE "PuzzleMode" AS ENUM ('RATED', 'CASUAL', 'RUSH', 'SURVIVAL', 'THEME', 'DAILY', 'CUSTOM', 'MISTAKE_REVIEW', 'SOLVED_REVIEW', 'RECOMMENDED');

-- AlterTable
ALTER TABLE "Puzzle" ADD COLUMN     "acceptedLines" JSONB,
ADD COLUMN     "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "dailyDate" DATE,
ADD COLUMN     "gameUrl" VARCHAR(500),
ADD COLUMN     "movesUci" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "nbPlays" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "objective" VARCHAR(160),
ADD COLUMN     "openingTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "popularity" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "primaryCategory" VARCHAR(40),
ADD COLUMN     "ratingDeviation" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sideToMove" "Color",
ADD COLUMN     "sourceLicense" VARCHAR(120),
ADD COLUMN     "sourceName" VARCHAR(160),
ADD COLUMN     "sourceNotes" TEXT,
ADD COLUMN     "sourceRetrievedAt" TIMESTAMP(3),
ADD COLUMN     "sourceUrl" VARCHAR(500);

-- AlterTable
ALTER TABLE "PuzzleAttempt" ADD COLUMN     "attemptToken" VARCHAR(80),
ADD COLUMN     "mode" "PuzzleMode" NOT NULL DEFAULT 'CASUAL',
ADD COLUMN     "rated" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ratingAfter" INTEGER,
ADD COLUMN     "ratingBefore" INTEGER,
ADD COLUMN     "ratingDelta" INTEGER,
ADD COLUMN     "sessionId" UUID;

-- AlterTable
ALTER TABLE "UserSettings" ADD COLUMN     "puzzleDifficulty" "Difficulty" NOT NULL DEFAULT 'INTERMEDIATE';

-- AlterTable
ALTER TABLE "UserStatistics" ADD COLUMN     "puzzlePeakRating" INTEGER NOT NULL DEFAULT 1200,
ADD COLUMN     "puzzleRatedAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "puzzleRatedSolved" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "puzzleRating" INTEGER NOT NULL DEFAULT 1200;

-- CreateTable
CREATE TABLE "PuzzleProgress" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "puzzleId" UUID NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "solvedAttempts" INTEGER NOT NULL DEFAULT 0,
    "solved" BOOLEAN NOT NULL DEFAULT false,
    "solvedAt" TIMESTAMP(3),
    "lastAttemptedAt" TIMESTAMP(3),
    "lastSolved" BOOLEAN,
    "bestTimeSeconds" INTEGER,
    "totalTimeSeconds" INTEGER NOT NULL DEFAULT 0,
    "hintsUsed" INTEGER NOT NULL DEFAULT 0,
    "ratedAttempted" BOOLEAN NOT NULL DEFAULT false,
    "ratedSolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzleProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzleRatingHistory" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "puzzleId" UUID,
    "attemptId" UUID,
    "rating" INTEGER NOT NULL,
    "ratingBefore" INTEGER NOT NULL,
    "ratingChange" INTEGER NOT NULL,
    "mode" "PuzzleMode" NOT NULL DEFAULT 'RATED',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PuzzleRatingHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzleSession" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "mode" "PuzzleMode" NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "durationSeconds" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER NOT NULL DEFAULT 0,
    "attempted" INTEGER NOT NULL DEFAULT 0,
    "solved" INTEGER NOT NULL DEFAULT 0,
    "bestStreak" INTEGER NOT NULL DEFAULT 0,
    "ratingBefore" INTEGER,
    "ratingAfter" INTEGER,
    "config" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzleSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PuzzleProgress_userId_solved_lastAttemptedAt_idx" ON "PuzzleProgress"("userId", "solved", "lastAttemptedAt");

-- CreateIndex
CREATE INDEX "PuzzleProgress_puzzleId_idx" ON "PuzzleProgress"("puzzleId");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzleProgress_userId_puzzleId_key" ON "PuzzleProgress"("userId", "puzzleId");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzleRatingHistory_attemptId_key" ON "PuzzleRatingHistory"("attemptId");

-- CreateIndex
CREATE INDEX "PuzzleRatingHistory_userId_recordedAt_idx" ON "PuzzleRatingHistory"("userId", "recordedAt");

-- CreateIndex
CREATE INDEX "PuzzleSession_userId_startedAt_idx" ON "PuzzleSession"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "PuzzleSession_userId_mode_startedAt_idx" ON "PuzzleSession"("userId", "mode", "startedAt");

-- CreateIndex
CREATE INDEX "Puzzle_isPublished_difficulty_rating_idx" ON "Puzzle"("isPublished", "difficulty", "rating");

-- CreateIndex
CREATE INDEX "Puzzle_isPublished_dailyDate_idx" ON "Puzzle"("isPublished", "dailyDate");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzleAttempt_attemptToken_key" ON "PuzzleAttempt"("attemptToken");

-- CreateIndex
CREATE INDEX "PuzzleAttempt_userId_mode_attemptedAt_idx" ON "PuzzleAttempt"("userId", "mode", "attemptedAt");

-- CreateIndex
CREATE INDEX "PuzzleAttempt_sessionId_idx" ON "PuzzleAttempt"("sessionId");

-- AddForeignKey
ALTER TABLE "PuzzleAttempt" ADD CONSTRAINT "PuzzleAttempt_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PuzzleSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleProgress" ADD CONSTRAINT "PuzzleProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleProgress" ADD CONSTRAINT "PuzzleProgress_puzzleId_fkey" FOREIGN KEY ("puzzleId") REFERENCES "Puzzle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleRatingHistory" ADD CONSTRAINT "PuzzleRatingHistory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleRatingHistory" ADD CONSTRAINT "PuzzleRatingHistory_puzzleId_fkey" FOREIGN KEY ("puzzleId") REFERENCES "Puzzle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleRatingHistory" ADD CONSTRAINT "PuzzleRatingHistory_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "PuzzleAttempt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleSession" ADD CONSTRAINT "PuzzleSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- GIN indexes for array containment queries used by puzzle filters.
CREATE INDEX "Puzzle_categories_gin_idx" ON "Puzzle" USING GIN ("categories");
CREATE INDEX "Puzzle_themes_gin_idx" ON "Puzzle" USING GIN ("themes");
