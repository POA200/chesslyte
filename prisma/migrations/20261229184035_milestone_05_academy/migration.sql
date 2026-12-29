-- CreateEnum
CREATE TYPE "CurriculumLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT', 'MASTER');

-- AlterTable
ALTER TABLE "LessonProgress" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "bestTimeSeconds" INTEGER,
ADD COLUMN     "correct" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "exerciseCompleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastPracticedAt" TIMESTAMP(3),
ADD COLUMN     "mastery" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "TrainingLesson" ADD COLUMN     "category" VARCHAR(80),
ADD COLUMN     "level" "CurriculumLevel" NOT NULL DEFAULT 'BEGINNER',
ADD COLUMN     "objective" TEXT,
ADD COLUMN     "sourceLicense" VARCHAR(120),
ADD COLUMN     "sourceName" VARCHAR(160),
ADD COLUMN     "sourceNotes" TEXT,
ADD COLUMN     "sourceRetrievedAt" TIMESTAMP(3),
ADD COLUMN     "sourceUrl" VARCHAR(500);

-- CreateTable
CREATE TABLE "AcademyPracticeAttempt" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "lessonId" UUID NOT NULL,
    "attemptToken" VARCHAR(80) NOT NULL,
    "kind" VARCHAR(24) NOT NULL,
    "success" BOOLEAN NOT NULL,
    "moves" JSONB,
    "timeSeconds" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AcademyPracticeAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AcademyPracticeAttempt_attemptToken_key" ON "AcademyPracticeAttempt"("attemptToken");

-- CreateIndex
CREATE INDEX "AcademyPracticeAttempt_userId_createdAt_idx" ON "AcademyPracticeAttempt"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AcademyPracticeAttempt_lessonId_idx" ON "AcademyPracticeAttempt"("lessonId");

-- CreateIndex
CREATE INDEX "TrainingLesson_module_category_level_idx" ON "TrainingLesson"("module", "category", "level");

-- AddForeignKey
ALTER TABLE "AcademyPracticeAttempt" ADD CONSTRAINT "AcademyPracticeAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademyPracticeAttempt" ADD CONSTRAINT "AcademyPracticeAttempt_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "TrainingLesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;
