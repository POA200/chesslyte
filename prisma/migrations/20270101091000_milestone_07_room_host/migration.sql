-- AlterTable
ALTER TABLE "Game" ADD COLUMN     "hostId" UUID,
ADD COLUMN     "hostColorPreference" VARCHAR(12) NOT NULL DEFAULT 'random';

-- CreateIndex
CREATE INDEX "Game_hostId_status_idx" ON "Game"("hostId", "status");
