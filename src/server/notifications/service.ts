import "server-only";
import type { NotificationType, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db/client";

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  href?: string | null;
  metadata?: Prisma.InputJsonValue;
}

async function isNotificationAllowed(
  client: DbClient,
  userId: string,
  type: NotificationType,
): Promise<boolean> {
  const select = {
    notifyFriendRequests: true,
    notifyGameInvitations: true,
    notifyRematches: true,
    notifyAchievements: true,
    notifyTrainingMilestones: true,
    notifyDailyReminders: true,
  } as const;
  const field: keyof typeof select =
    type === "FRIEND_REQUEST" || type === "FRIEND_ACCEPTED"
      ? "notifyFriendRequests"
      : type === "GAME_INVITATION"
        ? "notifyGameInvitations"
        : type === "REMATCH_REQUEST"
          ? "notifyRematches"
          : type === "ACHIEVEMENT"
            ? "notifyAchievements"
            : type === "TRAINING_MILESTONE"
              ? "notifyTrainingMilestones"
              : "notifyDailyReminders";
  try {
    const settings = await client.userSettings.findUnique({
      where: { userId },
      select,
    });
    if (settings && settings[field] === false) return false;
  } catch {
    // If preferences cannot be read, default to delivering the notification.
  }
  return true;
}

export async function createNotificationInTx(
  client: DbClient,
  input: CreateNotificationInput,
): Promise<{ id: string } | null> {
  if (!(await isNotificationAllowed(client, input.userId, input.type))) {
    return null;
  }
  try {
    return await client.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title.slice(0, 140),
        body: input.body.slice(0, 500),
        href: input.href?.slice(0, 300) ?? null,
        metadata: input.metadata,
      },
      select: { id: true },
    });
  } catch (error) {
    console.error("Failed to create notification:", error);
    return null;
  }
}

export async function createNotification(
  input: CreateNotificationInput,
): Promise<{ id: string } | null> {
  return createNotificationInTx(prisma, input);
}
