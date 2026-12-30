import "dotenv/config";
import net from "node:net";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { loadContentFromDisk } from "../src/server/content/load-content";
import { importContent } from "../src/server/content/import";

net.setDefaultAutoSelectFamilyAttemptTimeout(2_500);

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to import content.");
  }
  const content = loadContentFromDisk();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 15_000,
      idleTimeoutMillis: 30_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    }),
  });
  try {
    const stats = await importContent(prisma, content);
    console.log(
      `Imported content: ${stats.curatedOpenings} curated openings, ${stats.referenceOpenings} reference openings, ${stats.curatedVariations} curated variations, ${stats.referenceVariations} reference variations, ${stats.traps} traps, ${stats.middlegameLessons} middlegame lessons, ${stats.endgameLessons} endgame lessons, ${stats.checkmatePatterns} checkmate patterns, ${stats.chessStyles} chess styles, ${stats.styleAssessmentExercises} style assessment exercises.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Content import failed:", error);
  process.exitCode = 1;
});
