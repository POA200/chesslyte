-- CreateTable
CREATE TABLE "StyleAssessmentExercise" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "content" JSONB NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StyleAssessmentExercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StyleAssessmentSession" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StyleAssessmentSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StyleAssessmentResponse" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "exerciseId" UUID NOT NULL,
    "exerciseSlug" VARCHAR(160) NOT NULL,
    "choiceId" VARCHAR(80) NOT NULL,
    "weights" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StyleAssessmentResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StyleAssessmentExercise_slug_key" ON "StyleAssessmentExercise"("slug");

-- CreateIndex
CREATE INDEX "StyleAssessmentExercise_isPublished_sortOrder_idx" ON "StyleAssessmentExercise"("isPublished", "sortOrder");

-- CreateIndex
CREATE INDEX "StyleAssessmentSession_userId_completedAt_idx" ON "StyleAssessmentSession"("userId", "completedAt");

-- CreateIndex
CREATE INDEX "StyleAssessmentResponse_sessionId_idx" ON "StyleAssessmentResponse"("sessionId");

-- CreateIndex
CREATE INDEX "StyleAssessmentResponse_exerciseId_idx" ON "StyleAssessmentResponse"("exerciseId");

-- CreateIndex
CREATE UNIQUE INDEX "StyleAssessmentResponse_sessionId_exerciseSlug_key" ON "StyleAssessmentResponse"("sessionId", "exerciseSlug");

-- AddForeignKey
ALTER TABLE "StyleAssessmentSession" ADD CONSTRAINT "StyleAssessmentSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StyleAssessmentResponse" ADD CONSTRAINT "StyleAssessmentResponse_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "StyleAssessmentSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StyleAssessmentResponse" ADD CONSTRAINT "StyleAssessmentResponse_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "StyleAssessmentExercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

