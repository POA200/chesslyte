"use server";

import { z } from "zod";
import { ActivityResult, ActivityType } from "@/generated/prisma/client";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import { recordActivity } from "@/server/progress/activity";

export type ProgressActionResult = { ok: true } | { ok: false; error: string };

/**
 * Records a completed game-analysis workflow (for example importing a PGN and
 * running Stockfish analysis). The server limits the event to once per local
 * day per user and verifies game ownership when a game id is supplied.
 */
export async function recordGameAnalysisAction(input?: {
  gameId?: string | null;
}): Promise<ProgressActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to record analysis." };
  const parsed = z
    .object({ gameId: z.string().trim().uuid().optional().nullable() })
    .safeParse(input ?? {});
  if (!parsed.success) return { ok: false, error: "Invalid analysis reference." };

  let sourceId: string | null = null;
  if (parsed.data.gameId) {
    const game = await prisma.game.findFirst({
      where: {
        id: parsed.data.gameId,
        status: "COMPLETED",
        OR: [
          { whitePlayerId: user.id },
          { blackPlayerId: user.id },
        ],
      },
      select: { id: true },
    });
    if (!game) return { ok: false, error: "Game not found." };
    sourceId = game.id;
  }

  try {
    await recordActivity({
      userId: user.id,
      type: ActivityType.GAME_ANALYSIS,
      module: "ANALYSIS",
      result: ActivityResult.SUCCESS,
      sourceId,
      sourceLabel: "Game analysis",
      eventKey: "game-analysis:{date}",
      xpKey: "game-analysis:{date}",
    });
    return { ok: true };
  } catch (error) {
    console.error("Failed to record game analysis activity:", error);
    return { ok: false, error: "Could not record analysis activity." };
  }
}
