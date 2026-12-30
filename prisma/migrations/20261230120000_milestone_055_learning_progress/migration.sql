-- CreateTable
CREATE TABLE "LearningProgress" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "lessonKey" VARCHAR(180) NOT NULL,
    "module" VARCHAR(40) NOT NULL,
    "mode" VARCHAR(20) NOT NULL,
    "stepIndex" INTEGER NOT NULL DEFAULT 0,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "score" INTEGER NOT NULL DEFAULT 0,
    "hintsUsed" INTEGER NOT NULL DEFAULT 0,
    "mistakes" INTEGER NOT NULL DEFAULT 0,
    "timeSeconds" INTEGER NOT NULL DEFAULT 0,
    "stepsCompleted" INTEGER NOT NULL DEFAULT 0,
    "stepsTotal" INTEGER NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LearningProgress_userId_lessonKey_mode_key" ON "LearningProgress"("userId", "lessonKey", "mode");

-- CreateIndex
CREATE INDEX "LearningProgress_userId_module_idx" ON "LearningProgress"("userId", "module");

-- CreateIndex
CREATE INDEX "LearningProgress_userId_updatedAt_idx" ON "LearningProgress"("userId", "updatedAt");

-- AddForeignKey
ALTER TABLE "LearningProgress" ADD CONSTRAINT "LearningProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Correct stored solver side for existing Lichess-format puzzles. The Lichess
-- FEN is the position before the opponent setup move, so the solver is the
-- opposite colour of the FEN side to move.
UPDATE "Puzzle"
SET "sideToMove" = CASE
    WHEN split_part("fen", ' ', 2) = 'b' THEN 'WHITE'::"Color"
    ELSE 'BLACK'::"Color"
END
WHERE "sideToMove" IS NOT NULL;
