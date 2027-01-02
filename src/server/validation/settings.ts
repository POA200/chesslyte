import { z } from "zod";
import {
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
import { TIME_CONTROLS } from "@/modules/multiplayer/types";
import { isValidTimeZone } from "@/modules/progress/timezone";
import { passwordSchema, usernameSchema } from "./auth";

const checkboxSchema = z.preprocess(
  (value) =>
    value === true || value === "on" || value === "true" || value === "1",
  z.boolean(),
);

function checkboxWithDefault(fallback: boolean) {
  return z.preprocess((value) => {
    if (value === undefined) return fallback;
    return (
      value === true ||
      value === "on" ||
      value === "true" ||
      value === "1" ||
      value === "yes"
    );
  }, z.boolean());
}

const optionalCheckboxSchema = checkboxWithDefault(true);
const optionalFalseCheckboxSchema = checkboxWithDefault(false);

const TIME_CONTROL_KEYS = TIME_CONTROLS.map((item) => item.key) as [
  string,
  ...string[],
];

const avatarSchema = z
  .string()
  .trim()
  .max(500, "Avatar URL must be at most 500 characters.")
  .refine(
    (value) =>
      value.length === 0 ||
      /^https?:\/\/[^\s]+$/i.test(value),
    "Enter an http(s) image URL or leave it blank.",
  )
  .transform((value) => (value.length === 0 ? null : value));

export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(50, "Display name must be at most 50 characters."),
  bio: z
    .string()
    .trim()
    .max(280, "Bio must be at most 280 characters.")
    .transform((value) => (value.length > 0 ? value : null)),
  avatarUrl: avatarSchema.optional().transform((value) => value ?? null),
});

export type ProfileInput = z.infer<typeof profileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "Choose a password different from your current one.",
    path: ["newPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const changeUsernameSchema = z.object({
  username: usernameSchema,
  currentPassword: z.string().min(1, "Enter your current password."),
});

export const themePreferenceSchema = z.object({
  theme: z.enum(ThemePreference),
});

export const preferencesSchema = z.object({
  boardTheme: z.enum(BoardTheme),
  pieceSet: z.enum(PieceSet),
  soundEnabled: checkboxSchema,
  showCoordinates: checkboxSchema,
  animationsEnabled: checkboxSchema,
  legalMoveIndicators: optionalCheckboxSchema,
  highlightLastMove: optionalCheckboxSchema,
  highlightCheck: optionalCheckboxSchema,
  animationSpeed: z.enum(AnimationSpeed).default("NORMAL"),
  premoveMode: z.enum(PremoveMode).default("ONE"),
  autoQueen: optionalFalseCheckboxSchema,
  confirmResignation: optionalCheckboxSchema,
  confirmDrawOffers: optionalCheckboxSchema,
  boardOrientation: z.enum(Color).default("WHITE"),
  defaultTimeControl: z.enum(TIME_CONTROL_KEYS).default("10+0"),
  defaultEngineStrength: z.preprocess(
    (value) => (value === undefined || value === "" ? 20 : value),
    z.coerce
      .number()
      .int("Enter a whole Skill Level between 0 and 20.")
      .min(0, "Skill Level must be between 0 and 20.")
      .max(20, "Skill Level must be between 0 and 20."),
  ),
  dailyGoalMinutes: z.preprocess(
    (value) => (value === undefined || value === "" ? 20 : value),
    z.coerce
      .number()
      .int("Enter a whole number of minutes.")
      .min(5, "Choose at least 5 minutes.")
      .max(180, "Choose at most 180 minutes."),
  ),
  puzzleDifficulty: z.enum(Difficulty).default("INTERMEDIATE"),
  preferredTrainingCategories: z
    .array(z.string().trim().min(1).max(60))
    .max(40)
    .default([]),
  defaultLessonDifficulty: z.enum(Difficulty).default("INTERMEDIATE"),
  timezone: z
    .string()
    .trim()
    .min(1, "Choose a timezone.")
    .max(64)
    .refine(isValidTimeZone, "Choose a valid IANA timezone, such as UTC or Europe/Berlin.")
    .default("UTC"),
  aiEnabled: optionalCheckboxSchema,
  explanationStyle: z.enum(["BEGINNER", "ADVANCED"]).default("BEGINNER"),
});

export type PreferencesInput = z.infer<typeof preferencesSchema>;

export const privacySchema = z.object({
  profileVisibility: z.enum(ProfileVisibility),
  gameVisibility: z.enum(GameVisibility),
  allowFriendRequests: optionalCheckboxSchema,
  showOnlineStatus: optionalCheckboxSchema,
  aiHistoryEnabled: optionalCheckboxSchema,
});

export type PrivacyInput = z.infer<typeof privacySchema>;

export const notificationSettingsSchema = z.object({
  notifyFriendRequests: optionalCheckboxSchema,
  notifyGameInvitations: optionalCheckboxSchema,
  notifyRematches: optionalCheckboxSchema,
  notifyAchievements: optionalCheckboxSchema,
  notifyTrainingMilestones: optionalCheckboxSchema,
  notifyDailyReminders: optionalCheckboxSchema,
});

export const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1, "Enter your password to confirm."),
  confirmation: z
    .string()
    .trim()
    .refine((value) => value === "DELETE", "Type DELETE to confirm account deletion."),
});
