import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { achievements } from "../src/data/achievements";
import { hashPassword } from "../src/server/auth/password";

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
