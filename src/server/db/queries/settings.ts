import "server-only";
import type { BoardTheme, PieceSet } from "@/generated/prisma/enums";
import { prisma } from "@/server/db/client";

export interface ProfileSettings {
  displayName: string;
  bio: string | null;
}

export interface PreferenceSettings {
  boardTheme: BoardTheme;
  pieceSet: PieceSet;
  soundEnabled: boolean;
  showCoordinates: boolean;
  animationsEnabled: boolean;
  dailyGoalMinutes: number;
}

export const DEFAULT_PREFERENCES: PreferenceSettings = {
  boardTheme: "FOREST",
  pieceSet: "CLASSIC",
  soundEnabled: true,
  showCoordinates: true,
  animationsEnabled: true,
  dailyGoalMinutes: 15,
};

export async function getProfileSettings(
  userId: string,
): Promise<ProfileSettings | null> {
  return prisma.userProfile.findUnique({
    where: { userId },
    select: { displayName: true, bio: true },
  });
}

export async function getPreferences(
  userId: string,
): Promise<PreferenceSettings> {
  const settings = await prisma.userSettings.findUnique({
    where: { userId },
    select: {
      boardTheme: true,
      pieceSet: true,
      soundEnabled: true,
      showCoordinates: true,
      animationsEnabled: true,
      dailyGoalMinutes: true,
    },
  });

  return settings ?? DEFAULT_PREFERENCES;
}

export async function getAccountJoinedAt(
  userId: string,
): Promise<Date | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { createdAt: true },
  });

  return user?.createdAt ?? null;
}
