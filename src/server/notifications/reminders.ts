import "server-only";
import { NotificationType } from "@/generated/prisma/client";
import {
  dateKeyToDateOnly,
  normalizeTimeZone,
  toLocalDateKey,
} from "@/modules/progress/timezone";
import { prisma } from "@/server/db/client";
import { createNotification } from "@/server/notifications/service";

/**
 * Creates at most one in-app daily reminder per user per local calendar day
 * when they have not yet completed a qualifying training activity.
 */
export async function ensureDailyTrainingReminder(userId: string): Promise<void> {
  const settings = await prisma.userSettings.findUnique({
    where: { userId },
    select: { timezone: true, notifyDailyReminders: true },
  });
  if (settings?.notifyDailyReminders === false) return;

  const timeZone = normalizeTimeZone(settings?.timezone);
  const now = new Date();
  const todayKey = toLocalDateKey(now, timeZone);
  const today = dateKeyToDateOnly(todayKey);

  const [qualifiedToday, recentReminders] = await Promise.all([
    prisma.activityEvent.findFirst({
      where: { userId, qualified: true, localDate: today },
      select: { id: true },
    }),
    prisma.notification.findMany({
      where: {
        userId,
        type: NotificationType.DAILY_REMINDER,
        createdAt: { gte: new Date(now.getTime() - 48 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { createdAt: true },
    }),
  ]);
  if (qualifiedToday) return;
  if (
    recentReminders.some(
      (reminder) => toLocalDateKey(reminder.createdAt, timeZone) === todayKey,
    )
  ) {
    return;
  }

  await createNotification({
    userId,
    type: NotificationType.DAILY_REMINDER,
    title: "Ready for today's training?",
    body: "Complete a lesson, puzzle, or game to keep your daily streak active.",
    href: "/dashboard",
    metadata: { localDate: todayKey },
  });
}
