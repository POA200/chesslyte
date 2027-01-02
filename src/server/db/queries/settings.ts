import "server-only";
import type {
  AnimationSpeed,
  BoardTheme,
  Color,
  Difficulty,
  GameVisibility,
  PieceSet,
  PremoveMode,
  ProfileVisibility,
  ThemePreference,
} from "@/generated/prisma/enums";
import { prisma } from "@/server/db/client";

export interface ProfileSettings {
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
}

export interface PreferenceSettings {
  theme: ThemePreference;
  boardTheme: BoardTheme;
  pieceSet: PieceSet;
  soundEnabled: boolean;
  showCoordinates: boolean;
  animationsEnabled: boolean;
  legalMoveIndicators: boolean;
  highlightLastMove: boolean;
  highlightCheck: boolean;
  animationSpeed: AnimationSpeed;
  premoveMode: PremoveMode;
  autoQueen: boolean;
  confirmResignation: boolean;
  confirmDrawOffers: boolean;
  boardOrientation: Color;
  defaultTimeControl: string;
  defaultEngineStrength: number;
  dailyGoalMinutes: number;
  puzzleDifficulty: Difficulty;
  preferredTrainingCategories: string[];
  defaultLessonDifficulty: Difficulty;
  timezone: string;
}

export interface PrivacySettings {
  profileVisibility: ProfileVisibility;
  gameVisibility: GameVisibility;
  allowFriendRequests: boolean;
  showOnlineStatus: boolean;
  aiHistoryEnabled: boolean;
  notifyFriendRequests: boolean;
  notifyGameInvitations: boolean;
  notifyRematches: boolean;
  notifyAchievements: boolean;
  notifyTrainingMilestones: boolean;
  notifyDailyReminders: boolean;
}

export const DEFAULT_PREFERENCES: PreferenceSettings = {
  theme: "SYSTEM",
  boardTheme: "FOREST",
  pieceSet: "CLASSIC",
  soundEnabled: true,
  showCoordinates: true,
  animationsEnabled: true,
  legalMoveIndicators: true,
  highlightLastMove: true,
  highlightCheck: true,
  animationSpeed: "NORMAL",
  premoveMode: "ONE",
  autoQueen: false,
  confirmResignation: true,
  confirmDrawOffers: true,
  boardOrientation: "WHITE",
  defaultTimeControl: "10+0",
  defaultEngineStrength: 20,
  dailyGoalMinutes: 15,
  puzzleDifficulty: "INTERMEDIATE",
  preferredTrainingCategories: [],
  defaultLessonDifficulty: "INTERMEDIATE",
  timezone: "UTC",
};

export const DEFAULT_PRIVACY: PrivacySettings = {
  profileVisibility: "PUBLIC",
  gameVisibility: "PUBLIC",
  allowFriendRequests: true,
  showOnlineStatus: true,
  aiHistoryEnabled: true,
  notifyFriendRequests: true,
  notifyGameInvitations: true,
  notifyRematches: true,
  notifyAchievements: true,
  notifyTrainingMilestones: true,
  notifyDailyReminders: true,
};

export async function getProfileSettings(
  userId: string,
): Promise<ProfileSettings | null> {
  return prisma.userProfile.findUnique({
    where: { userId },
    select: { displayName: true, bio: true, avatarUrl: true },
  });
}

export async function getPreferences(
  userId: string,
): Promise<PreferenceSettings> {
  const settings = await prisma.userSettings.findUnique({
    where: { userId },
    select: {
      theme: true,
      boardTheme: true,
      pieceSet: true,
      soundEnabled: true,
      showCoordinates: true,
      animationsEnabled: true,
      legalMoveIndicators: true,
      highlightLastMove: true,
      highlightCheck: true,
      animationSpeed: true,
      premoveMode: true,
      autoQueen: true,
      confirmResignation: true,
      confirmDrawOffers: true,
      boardOrientation: true,
      defaultTimeControl: true,
      defaultEngineStrength: true,
      dailyGoalMinutes: true,
      puzzleDifficulty: true,
      preferredTrainingCategories: true,
      defaultLessonDifficulty: true,
      timezone: true,
    },
  });
  if (!settings) return { ...DEFAULT_PREFERENCES };
  return {
    ...DEFAULT_PREFERENCES,
    ...settings,
    timezone: settings.timezone ?? DEFAULT_PREFERENCES.timezone,
    preferredTrainingCategories: settings.preferredTrainingCategories ?? [],
  };
}

export async function getPrivacySettings(
  userId: string,
): Promise<PrivacySettings> {
  const settings = await prisma.userSettings.findUnique({
    where: { userId },
    select: {
      profileVisibility: true,
      gameVisibility: true,
      allowFriendRequests: true,
      showOnlineStatus: true,
      aiHistoryEnabled: true,
      notifyFriendRequests: true,
      notifyGameInvitations: true,
      notifyRematches: true,
      notifyAchievements: true,
      notifyTrainingMilestones: true,
      notifyDailyReminders: true,
    },
  });
  if (!settings) return { ...DEFAULT_PRIVACY };
  return settings;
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
