"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActivityResult, ActivityType } from "@/generated/prisma/client";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import {
  PROGRESS_TX_OPTIONS,
  recordActivityInTx,
} from "@/server/progress/activity";

type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const recordTrapSchema = z.object({
  trapId: z.string().trim().uuid("Invalid trap."),
  mode: z.enum(["learn", "practice", "defense"]),
  success: z.boolean(),
});

export async function recordTrapResultAction(input: {
  trapId: string;
  mode: "learn" | "practice" | "defense";
  success: boolean;
}): Promise<
  ActionResult<{
    learnCompleted: boolean;
    practiceCompleted: boolean;
    defenseCompleted: boolean;
    attempts: number;
    correct: number;
  }>
> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to track trap progress." };
  const parsed = recordTrapSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid result.",
    };
  }
  const trap = await prisma.trap.findFirst({
    where: { id: parsed.data.trapId, isPublished: true },
    select: { id: true, slug: true },
  });
  if (!trap) return { ok: false, error: "Trap not found." };

  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.trapProgress.findUnique({
      where: { userId_trapId: { userId: user.id, trapId: trap.id } },
    });
    const learnCompleted =
      existing?.learnCompleted || (parsed.data.mode === "learn" && parsed.data.success);
    const practiceCompleted =
      existing?.practiceCompleted ||
      (parsed.data.mode === "practice" && parsed.data.success);
    const defenseCompleted =
      existing?.defenseCompleted ||
      (parsed.data.mode === "defense" && parsed.data.success);
    const attempts = (existing?.attempts ?? 0) + (parsed.data.mode === "learn" ? 0 : 1);
    const correct =
      (existing?.correct ?? 0) + (parsed.data.mode !== "learn" && parsed.data.success ? 1 : 0);

    const savedRow = await tx.trapProgress.upsert({
      where: { userId_trapId: { userId: user.id, trapId: trap.id } },
      create: {
        userId: user.id,
        trapId: trap.id,
        learnCompleted,
        practiceCompleted,
        defenseCompleted,
        attempts,
        correct,
        lastPracticedAt: new Date(),
      },
      update: {
        learnCompleted,
        practiceCompleted,
        defenseCompleted,
        attempts,
        correct,
        lastPracticedAt: new Date(),
      },
      select: {
        learnCompleted: true,
        practiceCompleted: true,
        defenseCompleted: true,
        attempts: true,
        correct: true,
      },
    });
    await recordActivityInTx(tx, {
      userId: user.id,
      type: ActivityType.OPENING_TRAP,
      module: "OPENING_TRAPS",
      result: parsed.data.success
        ? ActivityResult.SUCCESS
        : ActivityResult.FAILURE,
      sourceId: trap.id,
      sourceLabel: trap.slug.slice(0, 160),
      ...(parsed.data.success
        ? { xpKey: `opening-trap:${trap.id}:${parsed.data.mode}` }
        : {}),
      metadata: {
        trapId: trap.id,
        mode: parsed.data.mode,
        success: parsed.data.success,
      },
    });
    return savedRow;
  }, PROGRESS_TX_OPTIONS);
  revalidatePath("/learn/traps");
  revalidatePath(`/learn/traps/${trap.slug}`);
  revalidatePath("/dashboard");
  revalidatePath("/profile");
  revalidatePath("/leaderboard");
  return { ok: true, data: saved };
}
