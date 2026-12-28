"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/types";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { deleteOtherSessions, requireUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import {
  changePasswordSchema,
  preferencesSchema,
  profileSchema,
} from "@/server/validation/settings";
import { toFieldErrors } from "@/server/validation/errors";

function textValue(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

export async function updateProfileAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();

  const parsed = profileSchema.safeParse({
    displayName: textValue(formData.get("displayName")),
    bio: textValue(formData.get("bio")),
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
      },
      update: {
        displayName: parsed.data.displayName,
        bio: parsed.data.bio,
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
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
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
    dailyGoalMinutes: textValue(formData.get("dailyGoalMinutes")),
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
    console.error("Failed to update preferences:", error);
    return {
      status: "error",
      message: "We couldn't save your preferences. Please try again.",
    };
  }

  revalidatePath("/settings/preferences");
  revalidatePath("/dashboard");

  return { status: "success", message: "Preferences saved." };
}
