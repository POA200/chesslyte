import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { UserRole } from "@/generated/prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/server/db/client";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_MS,
  generateSessionToken,
  hashSessionToken,
} from "./session-token";

export interface SessionUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  displayName: string;
  avatarUrl: string | null;
}

export interface SessionMetadata {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function getRequestMetadata(): Promise<SessionMetadata> {
  const headerList = await headers();
  const forwardedFor = headerList.get("x-forwarded-for");

  return {
    ipAddress:
      forwardedFor?.split(",")[0]?.trim() ||
      headerList.get("x-real-ip") ||
      null,
    userAgent: headerList.get("user-agent"),
  };
}

async function isSecureRequest(): Promise<boolean> {
  if (env.NEXT_PUBLIC_APP_URL.startsWith("https://")) return true;

  const headerList = await headers();
  const forwardedProto = headerList.get("x-forwarded-proto");
  return forwardedProto?.split(",")[0]?.trim() === "https";
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    select: {
      id: true,
      expiresAt: true,
      lastUsedAt: true,
      user: {
        select: {
          id: true,
          username: true,
          email: true,
          role: true,
          profile: {
            select: { displayName: true, avatarUrl: true },
          },
        },
      },
    },
  });

  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session
      .deleteMany({ where: { id: session.id } })
      .catch(() => undefined);
    return null;
  }

  const twelveHours = 1000 * 60 * 60 * 12;
  if (Date.now() - session.lastUsedAt.getTime() > twelveHours) {
    await prisma.session
      .update({
        where: { id: session.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => undefined);
  }

  return {
    id: session.user.id,
    username: session.user.username,
    email: session.user.email,
    role: session.user.role,
    displayName: session.user.profile?.displayName ?? session.user.username,
    avatarUrl: session.user.profile?.avatarUrl ?? null,
  };
});

export async function createSession(
  userId: string,
  metadata?: SessionMetadata,
): Promise<void> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt,
      ipAddress: metadata?.ipAddress?.slice(0, 45) ?? null,
      userAgent: metadata?.userAgent?.slice(0, 512) ?? null,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureRequest(),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashSessionToken(token) },
    });
  }

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureRequest(),
    path: "/",
    maxAge: 0,
  });
}

export async function deleteOtherSessions(userId: string): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  await prisma.session.deleteMany({
    where: {
      userId,
      ...(token
        ? { tokenHash: { not: hashSessionToken(token) } }
        : {}),
    },
  });
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireGuest(): Promise<void> {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");
}
