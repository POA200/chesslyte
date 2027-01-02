"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/types";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import {
  deleteOtherSessions,
  destroyCurrentSession,
  requireUser,
} from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import {
  changePasswordSchema,
  changeUsernameSchema,
  deleteAccountSchema,
  notificationSettingsSchema,
  preferencesSchema,
  privacySchema,
  profileSchema,
  themePreferenceSchema,
} from "@/server/validation/settings";
import { toFieldErrors } from "@/server/validation/errors";

function textValue(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

function revalidateProgressSurfaces() {
  revalidatePath("/", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/profile");
  revalidatePath("/leaderboard");
  revalidatePath("/progress");
}

export async function updateProfileAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();

  const parsed = profileSchema.safeParse({
    displayName: textValue(formData.get("displayName")),
    bio: textValue(formData.get("bio")),
    avatarUrl: textValue(formData.get("avatarUrl")),
  });

  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: toFieldErrors(parsed.error),
      values: {
        displayName: textValue(formData.get("displayName")),
        bio: textValue(formData.get("bio")),
      },
    };
  }

  try {
    await prisma.userProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        displayName: parsed.data.displayName,
        bio: parsed.data.bio,
        avatarUrl: parsed.data.avatarUrl,
      },
      update: {
        displayName: parsed.data.displayName,
        bio: parsed.data.bio,
        avatarUrl: parsed.data.avatarUrl,
      },
    });
  } catch (error) {
    console.error("Failed to update profile:", error);
    return {
      status: "error",
      message: "We couldn't save your profile. Please try again.",
    };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Profile updated." };
}

export async function changeUsernameAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const rawUsername = textValue(formData.get("username"));
  const parsed = changeUsernameSchema.safeParse({
    username: rawUsername,
    currentPassword: textValue(formData.get("currentPassword")),
  });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: toFieldErrors(parsed.error),
      values: { username: rawUsername },
    };
  }
  if (parsed.data.username === user.username) {
    return {
      status: "error",
      fieldErrors: { username: ["That is already your username."] },
      values: { username: rawUsername },
    };
  }
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });
  if (!account) {
    return { status: "error", message: "We couldn't find your account." };
  }
  const valid = await verifyPassword(
    account.passwordHash,
    parsed.data.currentPassword,
  );
  if (!valid) {
    return {
      status: "error",
      fieldErrors: { currentPassword: ["Current password is incorrect."] },
      values: { username: rawUsername },
    };
  }
  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { username: parsed.data.username },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        status: "error",
        fieldErrors: { username: ["This username is already taken."] },
        values: { username: rawUsername },
      };
    }
    console.error("Failed to change username:", error);
    return {
      status: "error",
      message: "We couldn't update your username. Please try again.",
    };
  }
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: `Username updated to @${parsed.data.username}.`,
  };
}

export async function changePasswordAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();

  const parsed = changePasswordSchema.safeParse({
    currentPassword: textValue(formData.get("currentPassword")),
    newPassword: textValue(formData.get("newPassword")),
    confirmPassword: textValue(formData.get("confirmPassword")),
  });

  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });

  if (!account) {
    return {
      status: "error",
      message: "We couldn't find your account. Please sign in again.",
    };
  }

  const currentPasswordValid = await verifyPassword(
    account.passwordHash,
    parsed.data.currentPassword,
  );

  if (!currentPasswordValid) {
    return {
      status: "error",
      fieldErrors: {
        currentPassword: ["Current password is incorrect."],
      },
    };
  }

  try {
    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
    });
    await deleteOtherSessions(user.id);
  } catch (error) {
    console.error("Failed to change password:", error);
    return {
      status: "error",
      message: "We couldn't update your password. Please try again.",
    };
  }

  return {
    status: "success",
    message: "Password updated. Other devices have been signed out.",
  };
}

export async function updateThemePreferenceAction(
  themeValue: string,
): Promise<FormState> {
  const user = await requireUser();
  const parsed = themePreferenceSchema.safeParse({
    theme: themeValue.trim().toUpperCase(),
  });
  if (!parsed.success) {
    return { status: "error", message: "Choose light, dark, or system theme." };
  }
  try {
    await prisma.userSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, theme: parsed.data.theme },
      update: { theme: parsed.data.theme },
    });
  } catch (error) {
    console.error("Failed to update theme:", error);
    return {
      status: "error",
      message: "We couldn't save your theme preference. Please try again.",
    };
  }
  revalidatePath("/settings/appearance");
  return { status: "success", message: "Theme preference saved." };
}

export async function updatePreferencesAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();

  const parsed = preferencesSchema.safeParse({
    boardTheme: textValue(formData.get("boardTheme")),
    pieceSet: textValue(formData.get("pieceSet")),
    soundEnabled: formData.get("soundEnabled"),
    showCoordinates: formData.get("showCoordinates"),
    animationsEnabled: formData.get("animationsEnabled"),
    legalMoveIndicators: formData.get("legalMoveIndicators"),
    highlightLastMove: formData.get("highlightLastMove"),
    highlightCheck: formData.get("highlightCheck"),
    animationSpeed: textValue(formData.get("animationSpeed")),
    premoveMode: textValue(formData.get("premoveMode")),
    autoQueen: formData.get("autoQueen"),
    confirmResignation: formData.get("confirmResignation"),
    confirmDrawOffers: formData.get("confirmDrawOffers"),
    boardOrientation: textValue(formData.get("boardOrientation")),
    defaultTimeControl: textValue(formData.get("defaultTimeControl")),
    defaultEngineStrength: textValue(formData.get("defaultEngineStrength")),
    dailyGoalMinutes: textValue(formData.get("dailyGoalMinutes")),
    puzzleDifficulty: textValue(formData.get("puzzleDifficulty")),
    preferredTrainingCategories: formData
      .getAll("preferredTrainingCategories")
      .filter((value): value is string => typeof value === "string"),
    defaultLessonDifficulty: textValue(formData.get("defaultLessonDifficulty")),
    timezone: textValue(formData.get("timezone")),
    aiEnabled: formData.get("aiEnabled"),
    explanationStyle: textValue(formData.get("explanationStyle")),
  });

  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  const { aiEnabled, explanationStyle, ...settings } = parsed.data;
  const animationsEnabled = settings.animationSpeed !== "OFF";
  try {
    await prisma.$transaction(async (tx) => {
      await tx.userSettings.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          ...settings,
          animationsEnabled,
        },
        update: {
          ...settings,
          animationsEnabled,
        },
      });
      await tx.aiSettings.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          enabled: aiEnabled,
          explanationStyle,
        },
        update: {
          enabled: aiEnabled,
          explanationStyle,
        },
      });
    });
  } catch (error) {
    console.error("Failed to update preferences:", error);
    return {
      status: "error",
      message: "We couldn't save your preferences. Please try again.",
    };
  }

  revalidatePath("/settings/preferences");
  revalidatePath("/settings/ai");
  revalidatePath("/assistant");
  revalidatePath("/dashboard");
  revalidatePath("/coach");
  revalidatePath("/");

  return { status: "success", message: "Preferences saved." };
}

export async function updatePrivacySettingsAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const parsed = privacySchema.safeParse({
    profileVisibility: textValue(formData.get("profileVisibility")),
    gameVisibility: textValue(formData.get("gameVisibility")),
    allowFriendRequests: formData.get("allowFriendRequests"),
    showOnlineStatus: formData.get("showOnlineStatus"),
    aiHistoryEnabled: formData.get("aiHistoryEnabled"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }
  try {
    await prisma.userSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...parsed.data },
      update: parsed.data,
    });
  } catch (error) {
    console.error("Failed to update privacy settings:", error);
    return {
      status: "error",
      message: "We couldn't save your privacy settings. Please try again.",
    };
  }
  revalidateProgressSurfaces();
  revalidatePath("/settings/privacy");
  revalidatePath("/play/friend");
  revalidatePath("/assistant");
  return { status: "success", message: "Privacy settings saved." };
}

export async function updateNotificationSettingsAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const parsed = notificationSettingsSchema.safeParse({
    notifyFriendRequests: formData.get("notifyFriendRequests"),
    notifyGameInvitations: formData.get("notifyGameInvitations"),
    notifyRematches: formData.get("notifyRematches"),
    notifyAchievements: formData.get("notifyAchievements"),
    notifyTrainingMilestones: formData.get("notifyTrainingMilestones"),
    notifyDailyReminders: formData.get("notifyDailyReminders"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }
  try {
    await prisma.userSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...parsed.data },
      update: parsed.data,
    });
  } catch (error) {
    console.error("Failed to update notification settings:", error);
    return {
      status: "error",
      message: "We couldn't save your notification settings. Please try again.",
    };
  }
  revalidatePath("/settings/notifications");
  revalidatePath("/", "layout");
  return { status: "success", message: "Notification settings saved." };
}

export async function deleteAccountAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const parsed = deleteAccountSchema.safeParse({
    currentPassword: textValue(formData.get("currentPassword")),
    confirmation: textValue(formData.get("confirmation")),
  });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });
  if (!account) {
    return { status: "error", message: "We couldn't find your account." };
  }
  const valid = await verifyPassword(
    account.passwordHash,
    parsed.data.currentPassword,
  );
  if (!valid) {
    return {
      status: "error",
      fieldErrors: { currentPassword: ["Current password is incorrect."] },
    };
  }
  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.delete({ where: { id: user.id } });
    });
  } catch (error) {
    console.error("Failed to delete account:", error);
    return {
      status: "error",
      message: "We couldn't delete your account. Please try again.",
    };
  }
  await destroyCurrentSession();
  revalidatePath("/", "layout");
  redirect("/?account=deleted");
}
