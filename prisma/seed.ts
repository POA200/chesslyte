import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { achievements } from "../src/data/achievements";
import { hashPassword } from "../src/server/auth/password";
import path from "node:path";
import { loadContentFromDisk } from "../src/server/content/load-content";
import { importContent } from "../src/server/content/import";
import { importPuzzlesFromFile } from "../src/server/content/import-puzzles";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to run the seed script.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function seedAchievements() {
  for (const achievement of achievements) {
    await prisma.achievement.upsert({
      where: { slug: achievement.slug },
      create: {
        slug: achievement.slug,
        name: achievement.name,
        description: achievement.description,
        category: achievement.category,
        icon: achievement.icon,
        xpReward: achievement.xpReward,
        sortOrder: achievement.sortOrder,
      },
      update: {
        name: achievement.name,
        description: achievement.description,
        category: achievement.category,
        icon: achievement.icon,
        xpReward: achievement.xpReward,
        sortOrder: achievement.sortOrder,
        isActive: true,
      },
    });
  }

  await prisma.achievement.updateMany({
    where: { slug: { notIn: achievements.map((achievement) => achievement.slug) } },
    data: { isActive: false },
  });

  console.log(`Seeded ${achievements.length} achievements.`);
}

async function seedDemoUser() {
  const passwordHash = await hashPassword("chesslyte-demo-2026");

  const user = await prisma.user.upsert({
    where: { email: "demo@chesslyte.app" },
    create: {
      username: "demo",
      email: "demo@chesslyte.app",
      passwordHash,
    },
    update: { passwordHash },
    select: { id: true },
  });

  await prisma.userProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      displayName: "Demo Player",
      bio: "Exploring Chesslyte one milestone at a time.",
    },
    update: {},
  });

  await prisma.userSettings.upsert({
    where: { userId: user.id },
    create: { userId: user.id },
    update: {},
  });

  await prisma.userStatistics.upsert({
    where: { userId: user.id },
    create: { userId: user.id },
    update: {},
  });

  console.log(
    "Demo account ready: demo@chesslyte.app (or username demo) / chesslyte-demo-2026",
  );
}

async function main() {
  await seedAchievements();
  const stats = await importContent(prisma, loadContentFromDisk());
  console.log(
    `Imported content: ${stats.curatedOpenings} curated openings, ${stats.referenceOpenings} reference openings, ${stats.curatedVariations} curated variations, ${stats.referenceVariations} reference variations, ${stats.traps} traps, ${stats.middlegameLessons} middlegame lessons, ${stats.endgameLessons} endgame lessons, ${stats.checkmatePatterns} checkmate patterns, ${stats.chessStyles} chess styles, ${stats.styleAssessmentExercises} style assessment exercises.`,
  );
  const puzzleStats = await importPuzzlesFromFile(
    prisma,
    path.join(process.cwd(), "content", "puzzles", "lichess-puzzles.csv.zst"),
  );
  console.log(
    `Imported puzzles: ${puzzleStats.inserted} inserted, ${puzzleStats.existing} already present, ${puzzleStats.invalid} invalid skipped.`,
  );

  if (process.env.SEED_DEMO_USER === "true") {
    await seedDemoUser();
  } else {
    console.log(
      "Skipping demo user. Set SEED_DEMO_USER=true to create the local demo account.",
    );
  }
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
