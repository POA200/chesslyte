import "server-only";
import { prisma } from "@/server/db/client";

export interface ProfileOverview {
  bio: string | null;
  countryCode: string | null;
  avatarUrl: string | null;
  joinedAt: Date;
  totalXp: number;
  puzzlesSolved: number;
  lessonsCompleted: number;
  gamesPlayed: number;
  unlockedAchievements: number;
  totalAchievements: number;
}

export async function getProfileOverview(
  userId: string,
): Promise<ProfileOverview | null> {
  const [
    user,
    profile,
    statistics,
    unlockedAchievements,
    totalAchievements,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true },
    }),
    prisma.userProfile.findUnique({
      where: { userId },
      select: { bio: true, countryCode: true, avatarUrl: true },
    }),
    prisma.userStatistics.findUnique({
      where: { userId },
      select: {
        totalXp: true,
        puzzlesSolved: true,
        lessonsCompleted: true,
        gamesPlayed: true,
      },
    }),
    prisma.userAchievement.count({ where: { userId } }),
    prisma.achievement.count({ where: { isActive: true } }),
  ]);

  if (!user) return null;

  return {
    bio: profile?.bio ?? null,
    countryCode: profile?.countryCode ?? null,
    avatarUrl: profile?.avatarUrl ?? null,
    joinedAt: user.createdAt,
    totalXp: statistics?.totalXp ?? 0,
    puzzlesSolved: statistics?.puzzlesSolved ?? 0,
    lessonsCompleted: statistics?.lessonsCompleted ?? 0,
    gamesPlayed: statistics?.gamesPlayed ?? 0,
    unlockedAchievements,
    totalAchievements,
  };
}
