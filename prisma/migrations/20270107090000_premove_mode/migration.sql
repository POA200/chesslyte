-- Premove support for casual bot games: one queued premove or multimove.
CREATE TYPE "PremoveMode" AS ENUM ('OFF', 'ONE', 'MULTI');

ALTER TABLE "UserSettings" ADD COLUMN "premoveMode" "PremoveMode" NOT NULL DEFAULT 'ONE';
