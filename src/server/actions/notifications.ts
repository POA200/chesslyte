"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/server/notifications/queries";

export async function markNotificationReadAction(
  notificationId: string,
): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!notificationId) return { ok: false };
  await markNotificationRead(user.id, notificationId);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<{ ok: boolean }> {
  const user = await requireUser();
  await markAllNotificationsRead(user.id);
  revalidatePath("/", "layout");
  return { ok: true };
}
