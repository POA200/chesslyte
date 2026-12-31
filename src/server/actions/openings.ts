"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActivityResult, ActivityType } from "@/generated/prisma/client";
import { Color } from "@/generated/prisma/enums";
import { STARTING_FEN, isValidFen } from "@/modules/chess/game";
import { parseUserMoveInput } from "@/modules/openings/content-parse";
import { applyPracticeResult, type PracticeProgressState } from "@/modules/openings/practice";
import { serializePracticeProgress } from "@/server/db/queries/openings";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import {
  PROGRESS_TX_OPTIONS,
  recordActivityInTx,
} from "@/server/progress/activity";

type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

async function getActionUser() {
  return getSessionUser();
}

const uuidSchema = z.string().trim().uuid("Invalid identifier.");

function toPracticeProgressState(
  progress: {
    attempts: number;
    correct: number;
    streak: number;
    bestStreak: number;
    mastery: number;
    easeFactor: number;
    intervalDays: number;
    lastPracticedAt: Date | null;
    nextReviewAt: Date | null;
  } | null,
): PracticeProgressState | null {
  if (!progress) return null;
  return {
    attempts: progress.attempts,
    correct: progress.correct,
    streak: progress.streak,
    bestStreak: progress.bestStreak,
    mastery: progress.mastery,
    easeFactor: progress.easeFactor,
    intervalDays: progress.intervalDays,
    lastPracticedAt: progress.lastPracticedAt,
    nextReviewAt: progress.nextReviewAt,
  };
}

export async function setOpeningFavoriteAction(input: {
  openingId: string;
  favorite: boolean;
}): Promise<ActionResult> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Please sign in to save favorites." };
  const parsed = z
    .object({ openingId: uuidSchema, favorite: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const opening = await prisma.opening.findFirst({
    where: { id: parsed.data.openingId, isPublished: true },
    select: { id: true, slug: true },
  });
  if (!opening) return { ok: false, error: "Opening not found." };
  try {
    await prisma.openingProgress.upsert({
      where: {
        userId_openingId: { userId: user.id, openingId: opening.id },
      },
      create: {
        userId: user.id,
        openingId: opening.id,
        favorite: parsed.data.favorite,
      },
      update: { favorite: parsed.data.favorite },
    });
  } catch (error) {
    console.error("Failed to update favorite:", error);
    return { ok: false, error: "Could not save your favorite. Please try again." };
  }
  revalidatePath("/learn/openings");
  revalidatePath(`/learn/openings/${opening.slug}`);
  return { ok: true };
}

export async function setOpeningCompletedAction(input: {
  openingId: string;
  completed: boolean;
}): Promise<ActionResult> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Please sign in to track progress." };
  const parsed = z
    .object({ openingId: uuidSchema, completed: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const opening = await prisma.opening.findFirst({
    where: { id: parsed.data.openingId, isPublished: true },
    select: { id: true, slug: true },
  });
  if (!opening) return { ok: false, error: "Opening not found." };
  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.openingProgress.findUnique({
        where: {
          userId_openingId: { userId: user.id, openingId: opening.id },
        },
        select: { completed: true },
      });
      const completedAt = parsed.data.completed
        ? (existing?.completed ? undefined : new Date())
        : null;
      await tx.openingProgress.upsert({
        where: {
          userId_openingId: { userId: user.id, openingId: opening.id },
        },
        create: {
          userId: user.id,
          openingId: opening.id,
          completed: parsed.data.completed,
          completedAt: parsed.data.completed ? new Date() : null,
        },
        update: {
          completed: parsed.data.completed,
          completedAt: parsed.data.completed
            ? (completedAt ?? new Date())
            : null,
        },
      });
      if (parsed.data.completed && !existing?.completed) {
        await recordActivityInTx(tx, {
          userId: user.id,
          type: ActivityType.OPENING_PRACTICE,
          module: "OPENINGS",
          result: ActivityResult.SUCCESS,
          sourceId: opening.id,
          sourceLabel: opening.slug,
          eventKey: `opening-guide:${opening.id}`,
          xpKey: `opening-guide:${opening.id}`,
          metadata: { openingId: opening.id, slug: opening.slug },
        });
      }
    }, PROGRESS_TX_OPTIONS);
  } catch (error) {
    console.error("Failed to update opening completion:", error);
    return { ok: false, error: "Could not save your progress. Please try again." };
  }
  revalidatePath("/learn/openings");
  revalidatePath(`/learn/openings/${opening.slug}`);
  revalidatePath("/dashboard");
  revalidatePath("/profile");
  revalidatePath("/leaderboard");
  return { ok: true };
}

const createRepertoireSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give the repertoire a name.")
    .max(80, "Repertoire name must be at most 80 characters."),
  side: z.enum(Color),
  description: z
    .string()
    .trim()
    .max(300, "Description must be at most 300 characters.")
    .optional()
    .transform((value) => (value ? value : null)),
});

const MAX_REPERTOIRES = 20;
const MAX_REPERTOIRE_ITEMS = 100;

export async function createRepertoireAction(input: {
  name: string;
  side: "WHITE" | "BLACK";
  description?: string;
}): Promise<ActionResult<{ id: string }>> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Please sign in to build a repertoire." };
  const parsed = createRepertoireSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid repertoire.",
    };
  }
  const count = await prisma.openingRepertoire.count({ where: { userId: user.id } });
  if (count >= MAX_REPERTOIRES) {
    return { ok: false, error: `You can keep up to ${MAX_REPERTOIRES} repertoires.` };
  }
  try {
    const created = await prisma.openingRepertoire.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        side: parsed.data.side,
        description: parsed.data.description,
      },
      select: { id: true },
    });
    revalidatePath("/learn/openings/repertoire");
    revalidatePath("/learn/openings/practice");
    return { ok: true, data: created };
  } catch (error) {
    console.error("Failed to create repertoire:", error);
    return {
      ok: false,
      error: "A repertoire with that name and side already exists.",
    };
  }
}

export async function deleteRepertoireAction(
  repertoireId: string,
): Promise<ActionResult> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = uuidSchema.safeParse(repertoireId);
  if (!parsed.success) return { ok: false, error: "Invalid repertoire." };
  const repertoire = await prisma.openingRepertoire.findFirst({
    where: { id: parsed.data, userId: user.id },
    select: { id: true, items: { select: { id: true } } },
  });
  if (!repertoire) return { ok: false, error: "Repertoire not found." };
  const progressKeys = repertoire.items.map((item) => `repertoire:${item.id}`);
  await prisma.$transaction([
    prisma.openingPracticeProgress.deleteMany({
      where: { userId: user.id, targetKey: { in: progressKeys } },
    }),
    prisma.openingRepertoire.delete({ where: { id: repertoire.id } }),
  ]);
  revalidatePath("/learn/openings/repertoire");
  revalidatePath("/learn/openings/practice");
  return { ok: true };
}

export async function deleteRepertoireItemAction(
  itemId: string,
): Promise<ActionResult> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = uuidSchema.safeParse(itemId);
  if (!parsed.success) return { ok: false, error: "Invalid repertoire line." };
  const item = await prisma.repertoireItem.findFirst({
    where: { id: parsed.data, repertoire: { userId: user.id } },
    select: { id: true, repertoireId: true },
  });
  if (!item) return { ok: false, error: "Repertoire line not found." };
  await prisma.$transaction([
    prisma.repertoireItem.delete({ where: { id: item.id } }),
    prisma.openingPracticeProgress.deleteMany({
      where: { userId: user.id, targetKey: `repertoire:${item.id}` },
    }),
  ]);
  revalidatePath("/learn/openings/repertoire");
  revalidatePath("/learn/openings/practice");
  return { ok: true };
}

const addRepertoireItemSchema = z.object({
  repertoireId: uuidSchema.optional(),
  newRepertoire: z
    .object({
      name: z
        .string()
        .trim()
        .min(1, "Give the repertoire a name.")
        .max(80, "Repertoire name must be at most 80 characters."),
      side: z.enum(Color),
      description: z.string().trim().max(300).optional(),
    })
    .optional(),
  name: z
    .string()
    .trim()
    .max(140, "Line name must be at most 140 characters.")
    .optional(),
  movesInput: z.string().trim().min(1, "Enter moves or a PGN.").max(5000),
  startFen: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000, "Notes must be at most 2000 characters.").optional(),
  openingId: uuidSchema.optional(),
  variationId: uuidSchema.optional(),
});

export async function addRepertoireItemAction(input: {
  repertoireId?: string;
  newRepertoire?: { name: string; side: "WHITE" | "BLACK"; description?: string };
  name?: string;
  movesInput: string;
  startFen?: string;
  notes?: string;
  openingId?: string;
  variationId?: string;
}): Promise<ActionResult<{ repertoireId: string; itemId: string }>> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Please sign in to save lines." };
  const parsed = addRepertoireItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid repertoire line.",
    };
  }
  const data = parsed.data;
  let repertoireId = data.repertoireId ?? null;

  if (repertoireId) {
    const repertoire = await prisma.openingRepertoire.findFirst({
      where: { id: repertoireId, userId: user.id },
      select: { id: true, side: true },
    });
    if (!repertoire) return { ok: false, error: "Repertoire not found." };
  } else if (data.newRepertoire) {
    const count = await prisma.openingRepertoire.count({ where: { userId: user.id } });
    if (count >= MAX_REPERTOIRES) {
      return { ok: false, error: `You can keep up to ${MAX_REPERTOIRES} repertoires.` };
    }
  } else {
    return { ok: false, error: "Choose a repertoire or create a new one." };
  }

  const startFen = data.startFen?.trim() || STARTING_FEN;
  if (!isValidFen(startFen)) {
    return { ok: false, error: "The starting FEN is not valid." };
  }
  let moves: string[];
  try {
    moves = parseUserMoveInput(data.movesInput, startFen);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not read those moves.",
    };
  }

  let openingId: string | null = null;
  let openingSlug: string | null = null;
  let openingName: string | null = null;
  let variationId: string | null = null;
  let variationName: string | null = null;

  if (data.variationId) {
    const variation = await prisma.openingVariation.findFirst({
      where: { id: data.variationId, opening: { isPublished: true } },
      select: {
        id: true,
        name: true,
        openingId: true,
        opening: { select: { slug: true, name: true } },
      },
    });
    if (!variation) return { ok: false, error: "Variation not found." };
    if (data.openingId && variation.openingId !== data.openingId) {
      return { ok: false, error: "That variation does not belong to this opening." };
    }
    variationId = variation.id;
    variationName = variation.name;
    openingId = variation.openingId;
    openingSlug = variation.opening.slug;
    openingName = variation.opening.name;
  } else if (data.openingId) {
    const opening = await prisma.opening.findFirst({
      where: { id: data.openingId, isPublished: true },
      select: { id: true, slug: true, name: true },
    });
    if (!opening) return { ok: false, error: "Opening not found." };
    openingId = opening.id;
    openingSlug = opening.slug;
    openingName = opening.name;
  }

  if (!repertoireId && data.newRepertoire) {
    try {
      const created = await prisma.openingRepertoire.create({
        data: {
          userId: user.id,
          name: data.newRepertoire.name,
          side: data.newRepertoire.side,
          description: data.newRepertoire.description?.trim() || null,
        },
        select: { id: true },
      });
      repertoireId = created.id;
    } catch (error) {
      console.error("Failed to create repertoire during item add:", error);
      return {
        ok: false,
        error: "A repertoire with that name and side already exists.",
      };
    }
  }
  if (!repertoireId) return { ok: false, error: "Repertoire not found." };

  const itemCount = await prisma.repertoireItem.count({
    where: { repertoireId },
  });
  if (itemCount >= MAX_REPERTOIRE_ITEMS) {
    return {
      ok: false,
      error: `A repertoire can hold up to ${MAX_REPERTOIRE_ITEMS} lines.`,
    };
  }

  const defaultName =
    variationName ?? openingName ?? `${moves.length} plies`;
  const name = data.name?.trim() || defaultName;
  try {
    const item = await prisma.repertoireItem.create({
      data: {
        repertoireId,
        openingId,
        variationId,
        name,
        moves: moves.join(" "),
        startFen,
        notes: data.notes?.trim() || null,
        sortOrder: itemCount + 1,
      },
      select: { id: true, repertoireId: true },
    });
    revalidatePath("/learn/openings/repertoire");
    revalidatePath("/learn/openings/practice");
    if (openingSlug) revalidatePath(`/learn/openings/${openingSlug}`);
    return {
      ok: true,
      data: { repertoireId: item.repertoireId, itemId: item.id },
    };
  } catch (error) {
    console.error("Failed to add repertoire item:", error);
    return { ok: false, error: "Could not save that line. Please try again." };
  }
}

export async function recordPracticeResultAction(input: {
  targetKey: string;
  correct: boolean;
}): Promise<ActionResult<{ progress: NonNullable<ReturnType<typeof serializePracticeProgress>> }>> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Please sign in to track mastery." };
  const parsed = z
    .object({
      targetKey: z.string().trim().min(3).max(180),
      correct: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid practice result." };

  let openingId: string | null = null;
  let variationId: string | null = null;
  let repertoireItemId: string | null = null;

  if (parsed.data.targetKey.startsWith("variation:")) {
    const variationKey = parsed.data.targetKey.slice("variation:".length);
    const id = uuidSchema.safeParse(variationKey);
    if (!id.success) return { ok: false, error: "Invalid variation." };
    const variation = await prisma.openingVariation.findFirst({
      where: { id: id.data, opening: { isPublished: true } },
      select: { id: true, openingId: true },
    });
    if (!variation) return { ok: false, error: "Variation not found." };
    variationId = variation.id;
    openingId = variation.openingId;
  } else if (parsed.data.targetKey.startsWith("repertoire:")) {
    const itemKey = parsed.data.targetKey.slice("repertoire:".length);
    const id = uuidSchema.safeParse(itemKey);
    if (!id.success) return { ok: false, error: "Invalid repertoire line." };
    const item = await prisma.repertoireItem.findFirst({
      where: { id: id.data, repertoire: { userId: user.id } },
      select: { id: true, openingId: true, variationId: true },
    });
    if (!item) return { ok: false, error: "Repertoire line not found." };
    repertoireItemId = item.id;
    openingId = item.openingId;
    variationId = item.variationId;
  } else {
    return { ok: false, error: "Unknown practice target." };
  }

  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.openingPracticeProgress.findUnique({
      where: {
        userId_targetKey: {
          userId: user.id,
          targetKey: parsed.data.targetKey,
        },
      },
    });
    const next = applyPracticeResult(
      toPracticeProgressState(existing),
      parsed.data.correct,
    );
    const savedRow = await tx.openingPracticeProgress.upsert({
      where: {
        userId_targetKey: {
          userId: user.id,
          targetKey: parsed.data.targetKey,
        },
      },
      create: {
        userId: user.id,
        targetKey: parsed.data.targetKey,
        openingId,
        variationId,
        repertoireItemId,
        attempts: next.attempts,
        correct: next.correct,
        streak: next.streak,
        bestStreak: next.bestStreak,
        mastery: next.mastery,
        easeFactor: next.easeFactor,
        intervalDays: next.intervalDays,
        lastPracticedAt: next.lastPracticedAt,
        nextReviewAt: next.nextReviewAt,
      },
      update: {
        openingId,
        variationId,
        repertoireItemId,
        attempts: next.attempts,
        correct: next.correct,
        streak: next.streak,
        bestStreak: next.bestStreak,
        mastery: next.mastery,
        easeFactor: next.easeFactor,
        intervalDays: next.intervalDays,
        lastPracticedAt: next.lastPracticedAt,
        nextReviewAt: next.nextReviewAt,
      },
    });
    await recordActivityInTx(tx, {
      userId: user.id,
      type: ActivityType.OPENING_PRACTICE,
      module: "OPENINGS",
      result: parsed.data.correct
        ? ActivityResult.SUCCESS
        : ActivityResult.FAILURE,
      sourceId: openingId ?? variationId ?? repertoireItemId ?? null,
      sourceLabel: parsed.data.targetKey.slice(0, 160),
      ...(parsed.data.correct
        ? {
            xpKey: `opening-practice:${(
              openingId ?? variationId ?? repertoireItemId ?? parsed.data.targetKey
            ).slice(0, 90)}:{date}`,
          }
        : {}),
      metadata: {
        targetKey: parsed.data.targetKey,
        correct: parsed.data.correct,
        mastery: next.mastery,
        streak: next.streak,
      },
    });
    return savedRow;
  }, PROGRESS_TX_OPTIONS);
  const progress = serializePracticeProgress(saved);
  if (!progress) return { ok: false, error: "Could not save progress." };
  revalidatePath("/learn/openings/practice");
  revalidatePath("/learn/openings/repertoire");
  revalidatePath("/learn/openings");
  revalidatePath("/dashboard");
  revalidatePath("/profile");
  revalidatePath("/leaderboard");
  return { ok: true, data: { progress } };
}
