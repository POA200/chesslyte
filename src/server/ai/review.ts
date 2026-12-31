import "server-only";
import { STARTING_FEN, ChessGame, uciToMoveInput } from "@/modules/chess/game";
import type { EngineScore } from "@/modules/engine/types";
import { identifyOpening } from "@/modules/analysis/openings";
import { resultLabel } from "@/modules/multiplayer/logic";
import { getTimeControlByClock } from "@/modules/multiplayer/types";
import type { AiGameReviewContext, AiReviewMoment } from "@/modules/ai-assistant/types";
import { prisma } from "@/server/db/client";
import {
  EngineUnavailableError,
  analyzePositionOnServer,
  type ServerEngineAnalysis,
} from "./stockfish-server";

export const REVIEW_ANALYSIS_DEPTH = 8;
export const REVIEW_MAX_MOMENTS = 10;
export const REVIEW_TIME_BUDGET_MS = 18_000;

function clampCp(value: number): number {
  return Math.max(-20_000, Math.min(20_000, Math.round(value)));
}

function evalToWhiteCp(
  score: EngineScore | null,
  sideToMove: "white" | "black",
): number | null {
  if (!score) return null;
  const sign = sideToMove === "white" ? 1 : -1;
  if (score.type === "cp") {
    return clampCp(score.value * sign);
  }
  const magnitude = 20_000 - Math.min(19, Math.abs(score.value)) * 100;
  return clampCp((score.value >= 0 ? 1 : -1) * sign * magnitude);
}

function formatWhiteEval(
  score: EngineScore | null,
  sideToMove: "white" | "black",
): string {
  if (!score) return "no score";
  if (score.type === "mate") {
    if (score.value === 0) return "mate";
    const side = score.value > 0 ? sideToMove : sideToMove === "white" ? "black" : "white";
    return `mate for ${side} in ${Math.abs(score.value)}`;
  }
  const cp = score.value * (sideToMove === "white" ? 1 : -1);
  return `${cp >= 0 ? "+" : ""}${(cp / 100).toFixed(2)}`;
}

function selectMoments(count: number): number[] {
  if (count <= REVIEW_MAX_MOMENTS) {
    return Array.from({ length: count }, (_, index) => index);
  }
  const selected = new Set<number>();
  selected.add(0);
  selected.add(1);
  selected.add(count - 2);
  selected.add(count - 1);
  for (let slot = 1; slot <= REVIEW_MAX_MOMENTS - 5; slot += 1) {
    const index = Math.round((slot * (count - 1)) / (REVIEW_MAX_MOMENTS - 3));
    if (index > 0 && index < count - 1) selected.add(index);
  }
  return [...selected].sort((a, b) => a - b).slice(0, REVIEW_MAX_MOMENTS);
}

export interface GameReviewAnalysisResult {
  reviewContext: AiGameReviewContext;
  pgn: string;
  openingName: string | null;
  whiteName: string;
  blackName: string;
  resultText: string;
  timeControlLabel: string;
}

export type GameReviewAnalysisOutcome =
  | { ok: true; data: GameReviewAnalysisResult }
  | { ok: false; code: "not_found" | "no_moves" | "invalid_game" | "engine_unavailable"; error: string };

export async function analyzeCompletedGameForReview(args: {
  gameId: string;
  userId: string;
  depth?: number;
}): Promise<GameReviewAnalysisOutcome> {
  const game = await prisma.game.findUnique({
    where: { id: args.gameId },
    include: {
      whitePlayer: {
        select: { id: true, username: true, profile: { select: { displayName: true } } },
      },
      blackPlayer: {
        select: { id: true, username: true, profile: { select: { displayName: true } } },
      },
      moves: { orderBy: { ply: "asc" }, select: { ply: true, uci: true, san: true } },
    },
  });
  if (!game) return { ok: false, code: "not_found", error: "Game not found." };
  if (game.whitePlayerId !== args.userId && game.blackPlayerId !== args.userId) {
    return { ok: false, code: "not_found", error: "Game not found." };
  }
  if (game.status !== "COMPLETED") {
    return { ok: false, code: "invalid_game", error: "Only completed games can be reviewed." };
  }
  if (game.moves.length === 0) {
    return { ok: false, code: "no_moves", error: "This game has no moves to analyze." };
  }

  const chess = new ChessGame(STARTING_FEN);
  for (const stored of game.moves) {
    const input = uciToMoveInput(stored.uci);
    if (!input) {
      return { ok: false, code: "invalid_game", error: "This game contains an invalid move." };
    }
    const attempt = chess.tryMove(input);
    if (!attempt.ok) {
      return { ok: false, code: "invalid_game", error: "This game contains an illegal move." };
    }
  }
  const records = chess.history();
  const whiteName =
    game.whitePlayer?.profile?.displayName?.trim() ||
    game.whitePlayer?.username ||
    game.whiteName ||
    "White";
  const blackName =
    game.blackPlayer?.profile?.displayName?.trim() ||
    game.blackPlayer?.username ||
    game.blackName ||
    "Black";
  const depth = Math.max(6, Math.min(14, Math.round(args.depth ?? REVIEW_ANALYSIS_DEPTH)));
  const indices = selectMoments(records.length);
  const cache = new Map<string, ServerEngineAnalysis>();
  const analyze = async (fen: string): Promise<ServerEngineAnalysis> => {
    const cached = cache.get(fen);
    if (cached) return cached;
    const result = await analyzePositionOnServer(fen, { depth, multiPV: 1 });
    cache.set(fen, result);
    return result;
  };

  const moments: AiReviewMoment[] = [];
  const startedAt = Date.now();
  try {
    for (const index of indices) {
      if (
        moments.length >= 3 &&
        Date.now() - startedAt > REVIEW_TIME_BUDGET_MS
      ) {
        break;
      }
      const record = records[index];
      if (!record) continue;
      const before = await analyze(record.fenBefore);
      const after = await analyze(record.fenAfter);
      const afterSide = record.color === "white" ? "black" : "white";
      const evalBeforeWhite = evalToWhiteCp(before.score, record.color);
      const evalAfterWhite = evalToWhiteCp(after.score, afterSide);
      let lossCp: number | null = null;
      if (evalBeforeWhite !== null && evalAfterWhite !== null) {
        const beforeMover =
          record.color === "white" ? evalBeforeWhite : -evalBeforeWhite;
        const afterMover =
          record.color === "white" ? evalAfterWhite : -evalAfterWhite;
        lossCp = Math.max(0, Math.min(2_000, Math.round(beforeMover - afterMover)));
      }
      const bestMoveUci = before.bestMove;
      let classification: AiReviewMoment["classification"];
      if (lossCp === null) {
        classification = "good";
      } else if (bestMoveUci === record.uci) {
        classification = "best";
      } else if (lossCp >= 300) {
        classification = "blunder";
      } else if (lossCp >= 150) {
        classification = "mistake";
      } else if (lossCp >= 60) {
        classification = "inaccuracy";
      } else {
        classification = "good";
      }
      moments.push({
        ply: record.ply,
        moveNumber: record.moveNumber,
        color: record.color,
        san: record.san,
        uci: record.uci,
        bestMoveUci,
        bestMoveSan: before.bestMoveSan,
        depth: Math.min(before.reachedDepth, after.reachedDepth),
        evalBeforeWhite,
        evalAfterWhite,
        evalBeforeLabel: formatWhiteEval(before.score, record.color),
        evalAfterLabel: formatWhiteEval(after.score, afterSide),
        lossCp,
        classification,
        pvSan: before.pvSan.slice(0, 8),
      });
    }
  } catch (error) {
    if (error instanceof EngineUnavailableError) {
      return {
        ok: false,
        code: "engine_unavailable",
        error: "Stockfish analysis is unavailable on the server right now.",
      };
    }
    return {
      ok: false,
      code: "engine_unavailable",
      error: "Stockfish analysis failed while reviewing this game.",
    };
  }

  const openingMatch = identifyOpening(records.map((record) => record.san));
  const timeControl = getTimeControlByClock(
    game.timeControlBaseSeconds,
    game.timeControlIncrementSeconds,
  );
  const analysedAll = indices.length >= records.length;
  const resultText = resultLabel(game.result) ?? "*";
  const reviewContext: AiGameReviewContext = {
    whiteName,
    blackName,
    result: resultText,
    timeControl: timeControl.label,
    plies: records.length,
    analyzedMoments: moments.length,
    depth,
    note: analysedAll
      ? "Stockfish analyzed every ply of this game."
      : `Stockfish analyzed ${moments.length} selected moments out of ${records.length} plies (opening, decisive and tactical moments); it did not analyze every move.`,
    moments,
  };
  const pgn =
    game.pgn ??
    `[Event "Chesslyte Multiplayer"]\n[White "${whiteName}"]\n[Black "${blackName}"]\n[Result "${resultText}"]\n\n${records.map((r) => r.san).join(" ")} ${resultText}`;
  return {
    ok: true,
    data: {
      reviewContext,
      pgn,
      openingName: openingMatch?.name ?? null,
      whiteName,
      blackName,
      resultText,
      timeControlLabel: timeControl.label,
    },
  };
}
