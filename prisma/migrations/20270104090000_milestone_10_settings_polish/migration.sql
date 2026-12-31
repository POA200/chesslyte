-- CreateEnum
CREATE TYPE "AnimationSpeed" AS ENUM ('OFF', 'FAST', 'NORMAL', 'SLOW');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BoardTheme" ADD VALUE 'BROWN';
ALTER TYPE "BoardTheme" ADD VALUE 'BLUE';
ALTER TYPE "BoardTheme" ADD VALUE 'PURPLE';
ALTER TYPE "BoardTheme" ADD VALUE 'GRAY';
ALTER TYPE "BoardTheme" ADD VALUE 'WOOD';
ALTER TYPE "BoardTheme" ADD VALUE 'TOURNAMENT';
ALTER TYPE "BoardTheme" ADD VALUE 'MINIMAL';

-- AlterEnum
ALTER TYPE "PieceSet" ADD VALUE 'MINIMAL';

-- AlterTable
ALTER TABLE "UserSettings" ADD COLUMN     "animationSpeed" "AnimationSpeed" NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "autoQueen" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "boardOrientation" "Color" NOT NULL DEFAULT 'WHITE',
ADD COLUMN     "confirmDrawOffers" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "confirmResignation" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "defaultEngineStrength" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "defaultLessonDifficulty" "Difficulty" NOT NULL DEFAULT 'INTERMEDIATE',
ADD COLUMN     "defaultTimeControl" VARCHAR(12) NOT NULL DEFAULT '10+0',
ADD COLUMN     "highlightCheck" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "highlightLastMove" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "legalMoveIndicators" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notifyAchievements" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notifyDailyReminders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notifyFriendRequests" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notifyGameInvitations" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notifyRematches" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notifyTrainingMilestones" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "preferredTrainingCategories" TEXT[] DEFAULT ARRAY[]::TEXT[];
