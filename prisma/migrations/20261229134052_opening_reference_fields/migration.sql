-- AlterTable
ALTER TABLE "Opening" ALTER COLUMN "difficulty" DROP NOT NULL,
ALTER COLUMN "difficulty" DROP DEFAULT,
ALTER COLUMN "popularity" DROP NOT NULL,
ALTER COLUMN "popularity" DROP DEFAULT,
ALTER COLUMN "style" DROP NOT NULL,
ALTER COLUMN "style" DROP DEFAULT;

-- AlterTable
ALTER TABLE "OpeningVariation" ADD COLUMN     "sourceLicense" VARCHAR(120),
ADD COLUMN     "sourceName" VARCHAR(160),
ADD COLUMN     "sourceNotes" TEXT,
ADD COLUMN     "sourceRetrievedAt" TIMESTAMP(3),
ADD COLUMN     "sourceUrl" VARCHAR(500);
