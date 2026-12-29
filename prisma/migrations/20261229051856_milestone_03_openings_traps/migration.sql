-- CreateEnum
CREATE TYPE "PlayingStyle" AS ENUM ('CLASSICAL', 'ROMANTIC', 'POSITIONAL', 'HYPERMODERN', 'DYNAMIC', 'SYSTEM', 'SOLID', 'GAMBIT');

-- AlterTable
ALTER TABLE "Opening" ADD COLUMN     "commonMistakes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "family" VARCHAR(120) NOT NULL DEFAULT '',
ADD COLUMN     "history" TEXT,
ADD COLUMN     "isCurated" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mainLineMoves" TEXT,
ADD COLUMN     "pawnStructures" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "popularity" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "recommendedSkill" VARCHAR(120),
ADD COLUMN     "side" "Color" NOT NULL DEFAULT 'WHITE',
ADD COLUMN     "sourceLicense" VARCHAR(120),
ADD COLUMN     "sourceName" VARCHAR(160),
ADD COLUMN     "sourceNotes" TEXT,
ADD COLUMN     "sourceRetrievedAt" TIMESTAMP(3),
ADD COLUMN     "sourceUrl" VARCHAR(500),
ADD COLUMN     "strategicPlans" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "strengths" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "style" "PlayingStyle" NOT NULL DEFAULT 'CLASSICAL',
ADD COLUMN     "tacticalMotifs" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "weaknesses" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "OpeningVariation" ADD COLUMN     "ecoCode" VARCHAR(3),
ADD COLUMN     "fen" VARCHAR(120),
ADD COLUMN     "isCurated" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isMainLine" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "moveExplanations" JSONB;

-- AlterTable
ALTER TABLE "Trap" ADD COLUMN     "criticalMistake" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "criticalMistakePly" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "defenseMoves" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "defensiveContinuation" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "ecoCode" VARCHAR(3),
ADD COLUMN     "explanation" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "isVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "moveExplanations" JSONB,
ADD COLUMN     "openingLabel" VARCHAR(160),
ADD COLUMN     "pgn" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "punishment" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sourceLicense" VARCHAR(120),
ADD COLUMN     "sourceName" VARCHAR(160),
ADD COLUMN     "sourceNotes" TEXT,
ADD COLUMN     "sourceRetrievedAt" TIMESTAMP(3),
ADD COLUMN     "sourceUrl" VARCHAR(500),
ADD COLUMN     "startingFen" VARCHAR(120) NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "OpeningProgress" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "openingId" UUID NOT NULL,
    "favorite" BOOLEAN NOT NULL DEFAULT false,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OpeningProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpeningRepertoire" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "side" "Color" NOT NULL,
    "description" VARCHAR(300),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OpeningRepertoire_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepertoireItem" (
    "id" UUID NOT NULL,
    "repertoireId" UUID NOT NULL,
    "openingId" UUID,
    "variationId" UUID,
    "name" VARCHAR(140) NOT NULL,
    "moves" TEXT NOT NULL,
    "startFen" VARCHAR(120) NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepertoireItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpeningPracticeProgress" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "targetKey" VARCHAR(160) NOT NULL,
    "openingId" UUID,
    "variationId" UUID,
    "repertoireItemId" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "correct" INTEGER NOT NULL DEFAULT 0,
    "streak" INTEGER NOT NULL DEFAULT 0,
    "bestStreak" INTEGER NOT NULL DEFAULT 0,
    "mastery" INTEGER NOT NULL DEFAULT 0,
    "easeFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "intervalDays" INTEGER NOT NULL DEFAULT 0,
    "lastPracticedAt" TIMESTAMP(3),
    "nextReviewAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OpeningPracticeProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrapProgress" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "trapId" UUID NOT NULL,
    "learnCompleted" BOOLEAN NOT NULL DEFAULT false,
    "practiceCompleted" BOOLEAN NOT NULL DEFAULT false,
    "defenseCompleted" BOOLEAN NOT NULL DEFAULT false,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "correct" INTEGER NOT NULL DEFAULT 0,
    "lastPracticedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrapProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OpeningProgress_userId_favorite_idx" ON "OpeningProgress"("userId", "favorite");

-- CreateIndex
CREATE INDEX "OpeningProgress_openingId_idx" ON "OpeningProgress"("openingId");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningProgress_userId_openingId_key" ON "OpeningProgress"("userId", "openingId");

-- CreateIndex
CREATE INDEX "OpeningRepertoire_userId_side_idx" ON "OpeningRepertoire"("userId", "side");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningRepertoire_userId_name_side_key" ON "OpeningRepertoire"("userId", "name", "side");

-- CreateIndex
CREATE INDEX "RepertoireItem_repertoireId_sortOrder_idx" ON "RepertoireItem"("repertoireId", "sortOrder");

-- CreateIndex
CREATE INDEX "RepertoireItem_openingId_idx" ON "RepertoireItem"("openingId");

-- CreateIndex
CREATE INDEX "RepertoireItem_variationId_idx" ON "RepertoireItem"("variationId");

-- CreateIndex
CREATE INDEX "OpeningPracticeProgress_userId_nextReviewAt_idx" ON "OpeningPracticeProgress"("userId", "nextReviewAt");

-- CreateIndex
CREATE INDEX "OpeningPracticeProgress_openingId_idx" ON "OpeningPracticeProgress"("openingId");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningPracticeProgress_userId_targetKey_key" ON "OpeningPracticeProgress"("userId", "targetKey");

-- CreateIndex
CREATE INDEX "TrapProgress_userId_idx" ON "TrapProgress"("userId");

-- CreateIndex
CREATE INDEX "TrapProgress_trapId_idx" ON "TrapProgress"("trapId");

-- CreateIndex
CREATE UNIQUE INDEX "TrapProgress_userId_trapId_key" ON "TrapProgress"("userId", "trapId");

-- CreateIndex
CREATE INDEX "Opening_isPublished_popularity_idx" ON "Opening"("isPublished", "popularity" DESC);

-- CreateIndex
CREATE INDEX "Opening_isPublished_family_idx" ON "Opening"("isPublished", "family");

-- CreateIndex
CREATE INDEX "Opening_isPublished_side_idx" ON "Opening"("isPublished", "side");

-- CreateIndex
CREATE INDEX "Opening_isPublished_difficulty_idx" ON "Opening"("isPublished", "difficulty");

-- CreateIndex
CREATE INDEX "Opening_isPublished_style_idx" ON "Opening"("isPublished", "style");

-- CreateIndex
CREATE INDEX "OpeningVariation_openingId_isCurated_sortOrder_idx" ON "OpeningVariation"("openingId", "isCurated", "sortOrder");

-- AddForeignKey
ALTER TABLE "OpeningProgress" ADD CONSTRAINT "OpeningProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningProgress" ADD CONSTRAINT "OpeningProgress_openingId_fkey" FOREIGN KEY ("openingId") REFERENCES "Opening"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningRepertoire" ADD CONSTRAINT "OpeningRepertoire_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepertoireItem" ADD CONSTRAINT "RepertoireItem_repertoireId_fkey" FOREIGN KEY ("repertoireId") REFERENCES "OpeningRepertoire"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepertoireItem" ADD CONSTRAINT "RepertoireItem_openingId_fkey" FOREIGN KEY ("openingId") REFERENCES "Opening"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepertoireItem" ADD CONSTRAINT "RepertoireItem_variationId_fkey" FOREIGN KEY ("variationId") REFERENCES "OpeningVariation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningPracticeProgress" ADD CONSTRAINT "OpeningPracticeProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningPracticeProgress" ADD CONSTRAINT "OpeningPracticeProgress_openingId_fkey" FOREIGN KEY ("openingId") REFERENCES "Opening"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningPracticeProgress" ADD CONSTRAINT "OpeningPracticeProgress_variationId_fkey" FOREIGN KEY ("variationId") REFERENCES "OpeningVariation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningPracticeProgress" ADD CONSTRAINT "OpeningPracticeProgress_repertoireItemId_fkey" FOREIGN KEY ("repertoireItemId") REFERENCES "RepertoireItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrapProgress" ADD CONSTRAINT "TrapProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrapProgress" ADD CONSTRAINT "TrapProgress_trapId_fkey" FOREIGN KEY ("trapId") REFERENCES "Trap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
