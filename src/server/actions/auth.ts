"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSafeRedirectPath } from "@/lib/redirect";
import type { FormState } from "@/types";
import { hashPassword, verifyDummyPassword, verifyPassword } from "@/server/auth/password";
import {
  createSession,
  destroyCurrentSession,
  getRequestMetadata,
} from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import { loginSchema, registerSchema } from "@/server/validation/auth";
import { toFieldErrors } from "@/server/validation/errors";

function textValue(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export async function registerAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const rawUsername = textValue(formData.get("username"));
  const rawEmail = textValue(formData.get("email"));
  const values = { username: rawUsername, email: rawEmail };

  const parsed = registerSchema.safeParse({
    username: rawUsername,
    email: rawEmail,
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: toFieldErrors(parsed.error),
      values,
    };
  }

  const { username, email, password } = parsed.data;

  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { username }] },
    select: { email: true, username: true },
  });

  if (existing) {
    const fieldErrors: Record<string, string[]> = {};
    if (existing.email === email) {
      fieldErrors.email = ["An account with this email already exists."];
    }
    if (existing.username === username) {
      fieldErrors.username = ["This username is already taken."];
    }
    return { status: "error", fieldErrors, values };
  }

  let userId: string;

  try {
    const passwordHash = await hashPassword(password);
    const displayName = rawUsername.trim().slice(0, 50) || username;

    const user = await prisma.user.create({
      data: {
        username,
        email,
        passwordHash,
        profile: { create: { displayName } },
        settings: { create: {} },
        statistics: { create: {} },
      },
      select: { id: true },
    });

    userId = user.id;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        status: "error",
        message: "An account with those details already exists.",
        values,
      };
    }

    console.error("Failed to register user:", error);
    return {
      status: "error",
      message: "We couldn't create your account right now. Please try again.",
      values,
    };
  }

  try {
    await createSession(userId, await getRequestMetadata());
  } catch (error) {
    console.error("Failed to create session after registration:", error);
    return {
      status: "error",
      message:
        "Your account was created, but we couldn't sign you in automatically. Please log in.",
      values,
    };
  }

  revalidatePath("/", "layout");
  redirect(getSafeRedirectPath(formData.get("next")));
}

export async function loginAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const rawIdentifier = textValue(formData.get("identifier"));
  const values = { identifier: rawIdentifier };

  const parsed = loginSchema.safeParse({
    identifier: rawIdentifier,
    password: formData.get("password"),
    next: textValue(formData.get("next")) || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: toFieldErrors(parsed.error),
      values,
    };
  }

  const { identifier, password, next } = parsed.data;
  const normalizedIdentifier = identifier.toLowerCase();

  const user = await prisma.user.findFirst({
    where: normalizedIdentifier.includes("@")
      ? { email: normalizedIdentifier }
      : { username: normalizedIdentifier },
    select: { id: true, passwordHash: true },
  });

  if (!user) {
    await verifyDummyPassword(password);
    return {
      status: "error",
      message: "Incorrect email, username, or password.",
      values,
    };
  }

  const passwordValid = await verifyPassword(user.passwordHash, password);
  if (!passwordValid) {
    return {
      status: "error",
      message: "Incorrect email, username, or password.",
      values,
    };
  }

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await createSession(user.id, await getRequestMetadata());
  } catch (error) {
    console.error("Failed to sign in user:", error);
    return {
      status: "error",
      message: "We couldn't sign you in right now. Please try again.",
      values,
    };
  }

  revalidatePath("/", "layout");
  redirect(getSafeRedirectPath(next));
}

export async function logoutAction(): Promise<void> {
  await destroyCurrentSession();
  revalidatePath("/", "layout");
  redirect("/login");
}
