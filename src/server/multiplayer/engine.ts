import "server-only";
import {
  ActivityResult,
  ActivityType,
  NotificationType,
  type GameResult,
  type GameStatus,
  type Prisma,
} from "@/generated/prisma/client";
import {
  STARTING_FEN,
  moveInputToUci,
  type MoveInput,
} from "@/modules/chess/game";
import {
  ABANDON_TIMEOUT_MS,
  ROOM_EXPIRY_MS,
  pgnResult,
  viewerColorFor,
} from "@/modules/multiplayer/logic";
import type {
  ColorPreference,
  MultiplayerColor,
} from "@/modules/multiplayer/types";
import {
  gameWithPlayersInclude,
  replayChessGame,
  replayStoredMoves,
  type GameWithPlayers,
} from "@/server/multiplayer/state";
import {
  generateRoomCode,
  generateSpectatorCode,
  normalizeRoomCode,
  randomColor,
} from "@/server/multiplayer/codes";
import { notifyGame } from "@/server/multiplayer/events";
import { prisma } from "@/server/db/client";
import { recordActivityInTx } from "@/server/progress/activity";
import { createNotificationInTx } from "@/server/notifications/service";

type Tx = Prisma.TransactionClient;
export type OperationResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

const TX_OPTIONS = { maxWait: 15_000, timeout: 30_000 };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

async function lockGame(tx: Tx, gameId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Game" WHERE id = CAST(${gameId} AS uuid) FOR UPDATE`;
}

async function fetchGameTx(tx: Tx, gameId: string): Promise<GameWithPlayers | null> {
  return tx.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });
}

async function displayNameFor(
  tx: Tx | typeof prisma,
  userId: string,
): Promise<{ username: string; displayName: string } | null> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      username: true,
      profile: { select: { displayName: true } },
    },
  });
  if (!user) return null;
  return {
    username: user.username,
    displayName: user.profile?.displayName?.trim() || user.username,
  };
}

async function touchUser(tx: Tx | typeof prisma, userId: string, now: Date) {
  await tx.user.update({ where: { id: userId }, data: { lastSeenAt: now } });
}

function playerName(player: GameWithPlayers["whitePlayer"], fallback: string | null): string {
  return player?.profile?.displayName?.trim() || player?.username || fallback || "Player";
}

function formatPgnDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}.${month}.${day}`;
}

function buildPgn(
  game: GameWithPlayers,
  moves: readonly { ply: number; uci: string }[],
  result: GameResult | null,
  termination: string | null,
): string {
  const chess = replayChessGame(moves);
  const base = game.timeControlBaseSeconds;
  const increment = game.timeControlIncrementSeconds ?? 0;
  chess.setHeaders({
    Event: "Chesslyte Multiplayer",
    Site: "Chesslyte",
    Date: formatPgnDate(game.startedAt ?? game.createdAt),
    Round: "-",
    White: playerName(game.whitePlayer, game.whiteName),
    Black: playerName(game.blackPlayer, game.blackName),
    Result: pgnResult(result),
    TimeControl: base === null ? "-" : `${base}+${increment}`,
    Termination: termination ?? "unterminated",
  });
  return chess.exportPgn();
}

async function applyStatistics(
  tx: Tx,
  game: GameWithPlayers,
  result: GameResult,
  endedAt: Date,
): Promise<void> {
  const entries: Array<{ userId: string | null; outcome: "win" | "loss" | "draw" }> = [];
  if (game.whitePlayerId) {
    entries.push({
      userId: game.whitePlayerId,
      outcome: result === "DRAW" ? "draw" : result === "WHITE_WIN" ? "win" : "loss",
    });
  }
  if (game.blackPlayerId) {
    entries.push({
      userId: game.blackPlayerId,
      outcome: result === "DRAW" ? "draw" : result === "BLACK_WIN" ? "win" : "loss",
    });
  }
  for (const entry of entries) {
    if (!entry.userId) continue;
    const update = {
      gamesPlayed: { increment: 1 },
      ...(entry.outcome === "win" ? { gamesWon: { increment: 1 } } : {}),
      ...(entry.outcome === "draw" ? { gamesDrawn: { increment: 1 } } : {}),
      ...(entry.outcome === "loss" ? { gamesLost: { increment: 1 } } : {}),
    };
    await tx.userStatistics.upsert({
      where: { userId: entry.userId },
      create: {
        userId: entry.userId,
        gamesPlayed: 1,
        gamesWon: entry.outcome === "win" ? 1 : 0,
        gamesDrawn: entry.outcome === "draw" ? 1 : 0,
        gamesLost: entry.outcome === "loss" ? 1 : 0,
      },
      update,
    });
    const startedAt = game.startedAt ?? game.createdAt;
    const durationSeconds = Math.max(
      0,
      Math.round((endedAt.getTime() - startedAt.getTime()) / 1000),
    );
    await recordActivityInTx(tx, {
      userId: entry.userId,
      type: ActivityType.MULTIPLAYER_GAME,
      module: "MULTIPLAYER",
      result:
        entry.outcome === "win"
          ? ActivityResult.SUCCESS
          : entry.outcome === "draw"
            ? ActivityResult.DRAW
            : ActivityResult.FAILURE,
      occurredAt: endedAt,
      durationSeconds,
      sourceId: game.id,
      sourceLabel: "Multiplayer game",
      eventKey: `multiplayer-game:${game.id}:${entry.userId}`,
      xpKey: `multiplayer-game:${game.id}:${entry.userId}`,
      qualified: true,
      metadata: {
        outcome: entry.outcome,
        result,
        timeControlBaseSeconds: game.timeControlBaseSeconds,
        timeControlIncrementSeconds: game.timeControlIncrementSeconds,
      },
    });
  }
}

interface FinishOptions {
  status: GameStatus;
  result: GameResult | null;
  termination: string;
  endedAt: Date;
  timePatch?: { whiteTimeMs?: number; blackTimeMs?: number };
}

async function finishGameInTx(
  tx: Tx,
  game: GameWithPlayers,
  moves: readonly { ply: number; uci: string }[],
  options: FinishOptions,
): Promise<GameWithPlayers> {
  const replay = replayStoredMoves(moves);
  const pgn = buildPgn(game, moves, options.result, options.termination);
  await tx.game.update({
    where: { id: game.id },
    data: {
      status: options.status,
      result: options.result,
      termination: options.termination,
      endedAt: options.endedAt,
      finalFen: replay.fen,
      pgn,
      drawOfferedBy: null,
      turnStartedAt: null,
      ...(options.timePatch ?? {}),
    },
  });
  await tx.friendInvitation.updateMany({
    where: { gameId: game.id, status: "PENDING" },
    data: { status: "EXPIRED" },
  });
  if (options.status === "COMPLETED" && options.result) {
    await applyStatistics(tx, game, options.result, options.endedAt);
  }
  const updated = await fetchGameTx(tx, game.id);
  if (!updated) throw new Error("Game disappeared while finishing.");
  return updated;
}

function turnFromMoveCount(moveCount: number): MultiplayerColor {
  return moveCount % 2 === 0 ? "white" : "black";
}

export function needsSettlement(game: GameWithPlayers, now: Date): boolean {
  const nowMs = now.getTime();
  if (
    game.status === "PENDING" &&
    game.expiresAt !== null &&
    game.expiresAt.getTime() <= nowMs
  ) {
    return true;
  }
  if (game.status !== "IN_PROGRESS") return false;
  const base = game.timeControlBaseSeconds;
  if (base !== null && game.turnStartedAt) {
    const side = turnFromMoveCount(game.moves.length);
    const remaining = side === "white" ? game.whiteTimeMs : game.blackTimeMs;
    if (
      remaining !== null &&
      remaining - (nowMs - game.turnStartedAt.getTime()) <= 0
    ) {
      return true;
    }
  }
  if (game.whitePlayerId && game.blackPlayerId) {
    const whiteLast = game.whiteLastSeenAt?.getTime() ?? null;
    const blackLast = game.blackLastSeenAt?.getTime() ?? null;
    if (whiteLast !== null && blackLast !== null) {
      const whiteGone = nowMs - whiteLast > ABANDON_TIMEOUT_MS;
      const blackGone = nowMs - blackLast > ABANDON_TIMEOUT_MS;
      if (whiteGone || blackGone) return true;
    }
  }
  return false;
}

async function settleGameInTx(
  tx: Tx,
  game: GameWithPlayers,
  now: Date,
): Promise<GameWithPlayers> {
  const nowMs = now.getTime();
  if (
    game.status === "PENDING" &&
    game.expiresAt !== null &&
    game.expiresAt.getTime() <= nowMs
  ) {
    return finishGameInTx(tx, game, game.moves, {
      status: "ABANDONED",
      result: null,
      termination: "room_expired",
      endedAt: now,
    });
  }
  if (game.status !== "IN_PROGRESS") return game;

  if (game.timeControlBaseSeconds !== null && game.turnStartedAt) {
    const side = turnFromMoveCount(game.moves.length);
    const remaining = side === "white" ? game.whiteTimeMs : game.blackTimeMs;
    if (remaining !== null) {
      const elapsed = Math.max(0, nowMs - game.turnStartedAt.getTime());
      if (remaining - elapsed <= 0) {
        return finishGameInTx(tx, game, game.moves, {
          status: "COMPLETED",
          result: side === "white" ? "BLACK_WIN" : "WHITE_WIN",
          termination: "timeout",
          endedAt: now,
          timePatch:
            side === "white"
              ? { whiteTimeMs: 0 }
              : { blackTimeMs: 0 },
        });
      }
    }
  }

  if (game.whitePlayerId && game.blackPlayerId) {
    const whiteLast = game.whiteLastSeenAt?.getTime() ?? null;
    const blackLast = game.blackLastSeenAt?.getTime() ?? null;
    if (whiteLast !== null && blackLast !== null) {
      const whiteGone = nowMs - whiteLast > ABANDON_TIMEOUT_MS;
      const blackGone = nowMs - blackLast > ABANDON_TIMEOUT_MS;
      if (whiteGone && blackGone) {
        return finishGameInTx(tx, game, game.moves, {
          status: "ABANDONED",
          result: null,
          termination: "abandoned",
          endedAt: now,
        });
      }
      if (whiteGone && !blackGone) {
        return finishGameInTx(tx, game, game.moves, {
          status: "COMPLETED",
          result: "BLACK_WIN",
          termination: "abandoned",
          endedAt: now,
        });
      }
      if (blackGone && !whiteGone) {
        return finishGameInTx(tx, game, game.moves, {
          status: "COMPLETED",
          result: "WHITE_WIN",
          termination: "abandoned",
          endedAt: now,
        });
      }
    }
  }
  return game;
}

export async function settleGameById(
  gameId: string,
  now: Date = new Date(),
): Promise<GameWithPlayers | null> {
  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, gameId);
    const game = await fetchGameTx(tx, gameId);
    if (!game) return { game: null, changed: false };
    if (!needsSettlement(game, now)) return { game, changed: false };
    const settled = await settleGameInTx(tx, game, now);
    return { game: settled, changed: true };
  }, TX_OPTIONS);
  if (result.changed) notifyGame(gameId);
  return result.game;
}

async function generateUniqueRoomIdentity(
  tx: Tx | typeof prisma,
): Promise<{ roomCode: string; spectatorCode: string }> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const roomCode = generateRoomCode();
    const spectatorCode = generateSpectatorCode();
    const existing = await tx.game.findFirst({
      where: { OR: [{ roomCode }, { spectatorCode }] },
      select: { id: true },
    });
    if (!existing) return { roomCode, spectatorCode };
  }
  throw new Error("Could not allocate a room code.");
}

export interface CreateRoomInput {
  userId: string;
  colorPreference: ColorPreference;
  baseSeconds: number | null;
  incrementSeconds: number | null;
  rated: boolean;
  isPublic: boolean;
}

export async function createRoom(
  input: CreateRoomInput,
): Promise<OperationResult<{ gameId: string; roomCode: string }>> {
  const now = new Date();
  const profile = await displayNameFor(prisma, input.userId);
  if (!profile) return { ok: false, error: "Account not found." };

  let whitePlayerId: string | null = null;
  let blackPlayerId: string | null = null;
  if (input.colorPreference === "white") whitePlayerId = input.userId;
  if (input.colorPreference === "black") blackPlayerId = input.userId;
  const whiteName = whitePlayerId ? profile.displayName : null;
  const blackName = blackPlayerId ? profile.displayName : null;
  const baseMs =
    input.baseSeconds === null ? null : Math.round(input.baseSeconds * 1000);

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const identity = await generateUniqueRoomIdentity(prisma);
    try {
      const created = await prisma.$transaction(async (tx) => {
        await touchUser(tx, input.userId, now);
        return tx.game.create({
          data: {
            hostId: input.userId,
            hostColorPreference: input.colorPreference,
            whitePlayerId,
            blackPlayerId,
            whiteName,
            blackName,
            status: "PENDING",
            roomCode: identity.roomCode,
            spectatorCode: identity.spectatorCode,
            isPublic: input.isPublic,
            expiresAt: new Date(now.getTime() + ROOM_EXPIRY_MS),
            timeControlBaseSeconds: input.baseSeconds,
            timeControlIncrementSeconds: input.incrementSeconds,
            rated: input.rated,
            whiteTimeMs: baseMs,
            blackTimeMs: baseMs,
            whiteLastSeenAt: whitePlayerId ? now : null,
            blackLastSeenAt: blackPlayerId ? now : null,
          },
          select: { id: true, roomCode: true },
        });
      }, TX_OPTIONS);
      return {
        ok: true,
        data: { gameId: created.id, roomCode: created.roomCode ?? identity.roomCode },
      };
    } catch (error) {
      if (isUniqueViolation(error) && attempt < 7) continue;
      throw error;
    }
  }
  return { ok: false, error: "Could not create a room right now. Please try again." };
}

export async function joinRoomByCode(
  userId: string,
  rawCode: string,
): Promise<OperationResult<{ gameId: string }>> {
  const code = normalizeRoomCode(rawCode);
  if (!code) return { ok: false, error: "Enter a room code." };
  const existing = await prisma.game.findUnique({
    where: { roomCode: code },
    select: { id: true },
  });
  if (!existing) return { ok: false, error: "No room matches that code." };

  const now = new Date();
  let changed = false;
  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, existing.id);
    let game = await fetchGameTx(tx, existing.id);
    if (!game) return { ok: false as const, error: "No room matches that code." };
    if (needsSettlement(game, now)) {
      game = await settleGameInTx(tx, game, now);
      changed = true;
    }

    if (game.whitePlayerId === userId || game.blackPlayerId === userId) {
      return { ok: true as const, data: { gameId: game.id } };
    }
    if (game.status === "PENDING" && game.expiresAt && game.expiresAt <= now) {
      return { ok: false as const, error: "This room has expired." };
    }
    if (game.status === "IN_PROGRESS") {
      return { ok: false as const, error: "This game has already started." };
    }
    if (game.status !== "PENDING") {
      return { ok: false as const, error: "This room is no longer available." };
    }
    if (userId === game.hostId) {
      return {
        ok: false as const,
        error:
          "You cannot join your own room. Share the invite link or room code with a friend.",
      };
    }
    if (game.whitePlayerId && game.blackPlayerId) {
      return { ok: false as const, error: "This room is full." };
    }

    const joinedProfile = await displayNameFor(tx, userId);
    if (!joinedProfile) {
      return { ok: false as const, error: "Account not found." };
    }

    let whitePlayerId = game.whitePlayerId;
    let blackPlayerId = game.blackPlayerId;
    let whiteName = game.whiteName;
    let blackName = game.blackName;
    let hostColor: MultiplayerColor | null = null;

    if (!whitePlayerId && !blackPlayerId) {
      const hostId = game.hostId;
      if (hostId) {
        const hostProfile = await displayNameFor(tx, hostId);
        hostColor = randomColor();
        if (hostColor === "white") {
          whitePlayerId = hostId;
          whiteName = hostProfile?.displayName ?? game.whiteName;
          blackPlayerId = userId;
          blackName = joinedProfile.displayName;
        } else {
          blackPlayerId = hostId;
          blackName = hostProfile?.displayName ?? game.blackName;
          whitePlayerId = userId;
          whiteName = joinedProfile.displayName;
        }
      } else {
        whitePlayerId = userId;
        whiteName = joinedProfile.displayName;
      }
    } else if (!whitePlayerId) {
      whitePlayerId = userId;
      whiteName = joinedProfile.displayName;
    } else {
      blackPlayerId = userId;
      blackName = joinedProfile.displayName;
    }

    await tx.game.update({
      where: { id: game.id },
      data: {
        whitePlayerId,
        blackPlayerId,
        whiteName,
        blackName,
        ...(hostColor === "white"
          ? { whiteLastSeenAt: game.whiteLastSeenAt ?? now }
          : hostColor === "black"
            ? { blackLastSeenAt: game.blackLastSeenAt ?? now }
            : {}),
        ...(whitePlayerId === userId
          ? { whiteLastSeenAt: now }
          : { blackLastSeenAt: now }),
      },
    });
    await touchUser(tx, userId, now);
    return { ok: true as const, data: { gameId: game.id } };
  }, TX_OPTIONS);

  if (result.ok && changed) notifyGame(existing.id);
  if (result.ok) notifyGame(existing.id);
  return result;
}

export async function setPlayerReady(
  userId: string,
  gameId: string,
  ready: boolean,
): Promise<OperationResult<{ gameId: string }>> {
  const now = new Date();
  let changed = false;
  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, gameId);
    let game = await fetchGameTx(tx, gameId);
    if (!game) return { ok: false as const, error: "Game not found." };
    if (needsSettlement(game, now)) {
      game = await settleGameInTx(tx, game, now);
      changed = true;
    }
    if (game.status !== "PENDING") {
      if (game.whitePlayerId === userId || game.blackPlayerId === userId) {
        return { ok: true as const, data: { gameId } };
      }
      return { ok: false as const, error: "This game is no longer waiting for players." };
    }
    const color = viewerColorFor(userId, game.whitePlayerId, game.blackPlayerId);
    if (!color) {
      if (game.hostId === userId && !game.whitePlayerId && !game.blackPlayerId) {
        return {
          ok: false as const,
          error: "Wait for an opponent to join before readying up.",
        };
      }
      return { ok: false as const, error: "You are not a player in this room." };
    }

    const whiteReady = color === "white" ? ready : game.whiteReady;
    const blackReady = color === "black" ? ready : game.blackReady;
    const bothAssigned = Boolean(game.whitePlayerId && game.blackPlayerId);
    const starting = bothAssigned && whiteReady && blackReady;
    const baseMs =
      game.timeControlBaseSeconds === null
        ? null
        : Math.round(game.timeControlBaseSeconds * 1000);

    await tx.game.update({
      where: { id: gameId },
      data: {
        whiteReady,
        blackReady,
        ...(color === "white" ? { whiteLastSeenAt: now } : { blackLastSeenAt: now }),
        ...(starting
          ? {
              status: "IN_PROGRESS",
              startedAt: now,
              turnStartedAt: now,
              expiresAt: null,
              whiteTimeMs: baseMs,
              blackTimeMs: baseMs,
              whiteLastSeenAt: now,
              blackLastSeenAt: now,
            }
          : {}),
      },
    });
    await touchUser(tx, userId, now);
    changed = true;
    return { ok: true as const, data: { gameId } };
  }, TX_OPTIONS);

  if (changed) notifyGame(gameId);
  return result;
}

export interface ApplyMoveInput {
  userId: string;
  gameId: string;
  move: MoveInput;
  expectedPly?: number;
}

export async function applyMove(
  input: ApplyMoveInput,
): Promise<OperationResult<{ duplicate?: boolean; gameId: string }>> {
  const now = new Date();
  const nowMs = now.getTime();
  let changed = false;

  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, input.gameId);
    let game = await fetchGameTx(tx, input.gameId);
    if (!game) return { ok: false as const, error: "Game not found." };
    if (needsSettlement(game, now)) {
      game = await settleGameInTx(tx, game, now);
      changed = true;
    }

    const color = viewerColorFor(input.userId, game.whitePlayerId, game.blackPlayerId);
    if (!color) {
      return { ok: false as const, error: "Only players in this game can move." };
    }

    const requestedUci = moveInputToUci(input.move).toLowerCase();
    const lastMove = game.moves[game.moves.length - 1] ?? null;
    const lastColor = lastMove
      ? lastMove.ply % 2 === 1
        ? "white"
        : "black"
      : null;
    if (
      lastMove &&
      lastColor === color &&
      lastMove.uci.toLowerCase() === requestedUci &&
      (input.expectedPly === undefined || input.expectedPly < game.moves.length)
    ) {
      return { ok: true as const, data: { gameId: game.id, duplicate: true } };
    }

    if (game.status === "PENDING") {
      return { ok: false as const, error: "The game has not started yet." };
    }
    if (game.status !== "IN_PROGRESS") {
      return { ok: false as const, error: "This game is already over." };
    }
    if (input.expectedPly !== undefined && input.expectedPly !== game.moves.length) {
      return {
        ok: false as const,
        error: "The position has changed. Refresh the game and try again.",
      };
    }

    const turn = turnFromMoveCount(game.moves.length);
    if (turn !== color) {
      return { ok: false as const, error: "It is not your turn." };
    }

    let whiteTimeMs = game.whiteTimeMs;
    let blackTimeMs = game.blackTimeMs;
    let moverClockAfter: number | null = null;
    if (game.timeControlBaseSeconds !== null) {
      const remaining = color === "white" ? game.whiteTimeMs : game.blackTimeMs;
      if (remaining === null) {
        return { ok: false as const, error: "Clock state is unavailable." };
      }
      const startedAt = game.turnStartedAt?.getTime() ?? nowMs;
      const elapsed = Math.max(0, nowMs - startedAt);
      const beforeIncrement = remaining - elapsed;
      if (beforeIncrement <= 0) {
        await finishGameInTx(tx, game, game.moves, {
          status: "COMPLETED",
          result: color === "white" ? "BLACK_WIN" : "WHITE_WIN",
          termination: "timeout",
          endedAt: now,
          timePatch:
            color === "white" ? { whiteTimeMs: 0 } : { blackTimeMs: 0 },
        });
        changed = true;
        return { ok: false as const, error: "Your time ran out." };
      }
      const increment = (game.timeControlIncrementSeconds ?? 0) * 1000;
      moverClockAfter = beforeIncrement + increment;
      if (color === "white") whiteTimeMs = moverClockAfter;
      else blackTimeMs = moverClockAfter;
    }

    const chess = replayChessGame(game.moves);
    const attempt = chess.tryMove(input.move);
    if (!attempt.ok || !attempt.move) {
      return { ok: false as const, error: "That move is not legal in this position." };
    }
    const record = attempt.move;
    const newPly = game.moves.length + 1;

    const newMove = await tx.gameMove.create({
      data: {
        gameId: game.id,
        ply: newPly,
        san: record.san,
        uci: record.uci,
        clockMsRemaining: moverClockAfter,
      },
      select: { ply: true, uci: true },
    });
    const allMoves = [...game.moves, newMove];

    const status = chess.status;
    if (status.isGameOver) {
      let resultValue: GameResult = "DRAW";
      let termination = "draw";
      if (status.isCheckmate) {
        resultValue = record.color === "white" ? "WHITE_WIN" : "BLACK_WIN";
        termination = "checkmate";
      } else if (status.isStalemate) {
        termination = "stalemate";
      } else if (status.isInsufficientMaterial) {
        termination = "insufficient_material";
      } else if (status.isThreefoldRepetition) {
        termination = "threefold_repetition";
      } else if (status.isFiftyMoveRule) {
        termination = "fifty_move_rule";
      }
      await finishGameInTx(tx, game, allMoves, {
        status: "COMPLETED",
        result: resultValue,
        termination,
        endedAt: now,
        timePatch:
          game.timeControlBaseSeconds !== null
            ? { whiteTimeMs: whiteTimeMs ?? 0, blackTimeMs: blackTimeMs ?? 0 }
            : undefined,
      });
      changed = true;
      return { ok: true as const, data: { gameId: game.id } };
    }

    await tx.game.update({
      where: { id: game.id },
      data:
        game.timeControlBaseSeconds === null
          ? {
              whiteTimeMs: null,
              blackTimeMs: null,
              turnStartedAt: now,
              drawOfferedBy: null,
            }
          : {
              whiteTimeMs: whiteTimeMs ?? game.whiteTimeMs,
              blackTimeMs: blackTimeMs ?? game.blackTimeMs,
              turnStartedAt: now,
              drawOfferedBy: null,
            },
    });
    changed = true;
    return { ok: true as const, data: { gameId: game.id } };
  }, TX_OPTIONS);

  if (changed) notifyGame(input.gameId);
  return result;
}

export async function resignGame(
  userId: string,
  gameId: string,
): Promise<OperationResult> {
  const now = new Date();
  let changed = false;
  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, gameId);
    let game = await fetchGameTx(tx, gameId);
    if (!game) return { ok: false as const, error: "Game not found." };
    if (needsSettlement(game, now)) {
      game = await settleGameInTx(tx, game, now);
      changed = true;
    }
    const color = viewerColorFor(userId, game.whitePlayerId, game.blackPlayerId);
    if (!color) return { ok: false as const, error: "You are not a player in this game." };
    if (game.status !== "IN_PROGRESS") {
      return { ok: false as const, error: "This game is not in progress." };
    }
    await finishGameInTx(tx, game, game.moves, {
      status: "COMPLETED",
      result: color === "white" ? "BLACK_WIN" : "WHITE_WIN",
      termination: "resignation",
      endedAt: now,
    });
    changed = true;
    return { ok: true as const, data: undefined };
  }, TX_OPTIONS);
  if (changed) notifyGame(gameId);
  return result;
}

export async function toggleDrawOffer(
  userId: string,
  gameId: string,
): Promise<OperationResult<{ offered: boolean }>> {
  const now = new Date();
  let changed = false;
  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, gameId);
    let game = await fetchGameTx(tx, gameId);
    if (!game) return { ok: false as const, error: "Game not found." };
    if (needsSettlement(game, now)) {
      game = await settleGameInTx(tx, game, now);
      changed = true;
    }
    const color = viewerColorFor(userId, game.whitePlayerId, game.blackPlayerId);
    if (!color) return { ok: false as const, error: "You are not a player in this game." };
    if (game.status !== "IN_PROGRESS") {
      return { ok: false as const, error: "This game is not in progress." };
    }
    const offering = game.drawOfferedBy !== userId;
    await tx.game.update({
      where: { id: gameId },
      data: { drawOfferedBy: offering ? userId : null },
    });
    changed = true;
    return { ok: true as const, data: { offered: offering } };
  }, TX_OPTIONS);
  if (changed) notifyGame(gameId);
  return result;
}

export async function respondToDraw(
  userId: string,
  gameId: string,
  accept: boolean,
): Promise<OperationResult> {
  const now = new Date();
  let changed = false;
  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, gameId);
    let game = await fetchGameTx(tx, gameId);
    if (!game) return { ok: false as const, error: "Game not found." };
    if (needsSettlement(game, now)) {
      game = await settleGameInTx(tx, game, now);
      changed = true;
    }
    const color = viewerColorFor(userId, game.whitePlayerId, game.blackPlayerId);
    if (!color) return { ok: false as const, error: "You are not a player in this game." };
    if (game.status !== "IN_PROGRESS") {
      return { ok: false as const, error: "This game is not in progress." };
    }
    if (!game.drawOfferedBy) {
      return { ok: false as const, error: "There is no draw offer to respond to." };
    }
    if (game.drawOfferedBy === userId) {
      return { ok: false as const, error: "You cannot respond to your own draw offer." };
    }
    if (!accept) {
      await tx.game.update({
        where: { id: gameId },
        data: { drawOfferedBy: null },
      });
      changed = true;
      return { ok: true as const, data: undefined };
    }
    await finishGameInTx(tx, game, game.moves, {
      status: "COMPLETED",
      result: "DRAW",
      termination: "draw_agreed",
      endedAt: now,
    });
    changed = true;
    return { ok: true as const, data: undefined };
  }, TX_OPTIONS);
  if (changed) notifyGame(gameId);
  return result;
}

export async function requestRematch(
  userId: string,
  gameId: string,
): Promise<OperationResult<{ gameId: string; newGameId: string | null; waiting: boolean }>> {
  const now = new Date();
  let changedGameId: string | null = null;
  let newGameId: string | null = null;

  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, gameId);
    const game = await fetchGameTx(tx, gameId);
    if (!game) return { ok: false as const, error: "Game not found." };
    const color = viewerColorFor(userId, game.whitePlayerId, game.blackPlayerId);
    if (!color) return { ok: false as const, error: "Only the players can request a rematch." };
    if (game.status !== "COMPLETED") {
      return { ok: false as const, error: "A rematch is available after the game finishes." };
    }
    if (game.rematchGameId) {
      return {
        ok: true as const,
        data: { gameId, newGameId: game.rematchGameId, waiting: false },
      };
    }
    if (game.rematchRequestedBy === userId) {
      return {
        ok: true as const,
        data: { gameId, newGameId: null, waiting: true },
      };
    }
    if (!game.rematchRequestedBy) {
      await tx.game.update({
        where: { id: gameId },
        data: { rematchRequestedBy: userId },
      });
      const opponentId =
        game.whitePlayerId === userId ? game.blackPlayerId : game.whitePlayerId;
      if (opponentId) {
        await createNotificationInTx(tx, {
          userId: opponentId,
          type: NotificationType.REMATCH_REQUEST,
          title: "Rematch requested",
          body: "Your opponent would like to play a rematch.",
          href: `/play/friend/game/${gameId}`,
          metadata: { gameId },
        });
      }
      changedGameId = gameId;
      return { ok: true as const, data: { gameId, newGameId: null, waiting: true } };
    }
    if (!game.whitePlayerId || !game.blackPlayerId) {
      return { ok: false as const, error: "This game cannot be rematched." };
    }

    const newWhiteId = game.blackPlayerId;
    const newBlackId = game.whitePlayerId;
    const newWhite = game.blackPlayer;
    const newBlack = game.whitePlayer;
    const identity = await generateUniqueRoomIdentity(tx);
    const baseMs =
      game.timeControlBaseSeconds === null
        ? null
        : Math.round(game.timeControlBaseSeconds * 1000);
    const created = await tx.game.create({
      data: {
        hostId: userId,
        hostColorPreference: newWhiteId === userId ? "white" : "black",
        whitePlayerId: newWhiteId,
        blackPlayerId: newBlackId,
        whiteName: playerName(newWhite, game.blackName),
        blackName: playerName(newBlack, game.whiteName),
        status: "IN_PROGRESS",
        roomCode: identity.roomCode,
        spectatorCode: identity.spectatorCode,
        isPublic: game.isPublic,
        expiresAt: null,
        timeControlBaseSeconds: game.timeControlBaseSeconds,
        timeControlIncrementSeconds: game.timeControlIncrementSeconds,
        rated: game.rated,
        whiteReady: true,
        blackReady: true,
        whiteTimeMs: baseMs,
        blackTimeMs: baseMs,
        startedAt: now,
        turnStartedAt: now,
        whiteLastSeenAt: now,
        blackLastSeenAt: now,
      },
      select: { id: true },
    });
    await tx.game.update({
      where: { id: gameId },
      data: { rematchRequestedBy: userId, rematchGameId: created.id },
    });
    await touchUser(tx, userId, now);
    changedGameId = gameId;
    newGameId = created.id;
    return {
      ok: true as const,
      data: { gameId, newGameId: created.id, waiting: false },
    };
  }, TX_OPTIONS);

  if (changedGameId) notifyGame(changedGameId);
  if (newGameId) notifyGame(newGameId);
  return result;
}

export async function cancelRematchRequest(
  userId: string,
  gameId: string,
): Promise<OperationResult> {
  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, gameId);
    const game = await fetchGameTx(tx, gameId);
    if (!game) return { ok: false as const, error: "Game not found." };
    const color = viewerColorFor(userId, game.whitePlayerId, game.blackPlayerId);
    if (!color) {
      return { ok: false as const, error: "Only the players can respond to a rematch." };
    }
    if (game.rematchGameId) {
      return { ok: false as const, error: "A rematch has already started." };
    }
    if (!game.rematchRequestedBy) {
      return { ok: false as const, error: "No pending rematch request." };
    }
    await tx.game.update({
      where: { id: gameId },
      data: { rematchRequestedBy: null },
    });
    return { ok: true as const, data: undefined };
  }, TX_OPTIONS);
  if (result.ok) notifyGame(gameId);
  return result;
}

export async function cancelPendingRoom(
  userId: string,
  gameId: string,
): Promise<OperationResult> {
  const now = new Date();
  let changed = false;
  const result = await prisma.$transaction(async (tx) => {
    await lockGame(tx, gameId);
    let game = await fetchGameTx(tx, gameId);
    if (!game) return { ok: false as const, error: "Room not found." };
    if (needsSettlement(game, now)) {
      game = await settleGameInTx(tx, game, now);
      changed = true;
    }
    if (game.hostId !== userId) {
      return { ok: false as const, error: "Only the room host can cancel this room." };
    }
    if (game.status !== "PENDING") {
      return { ok: false as const, error: "This room is no longer waiting for players." };
    }
    await finishGameInTx(tx, game, game.moves, {
      status: "ABANDONED",
      result: null,
      termination: "cancelled",
      endedAt: now,
    });
    changed = true;
    return { ok: true as const, data: undefined };
  }, TX_OPTIONS);
  if (changed) notifyGame(gameId);
  return result;
}

export async function cloneGameForInvitation(
  senderId: string,
  gameId: string,
): Promise<OperationResult<GameWithPlayers>> {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });
  if (!game) return { ok: false, error: "Game not found." };
  if (game.hostId !== senderId) {
    return { ok: false, error: "Only the room host can invite players." };
  }
  return { ok: true, data: game };
}

export async function getGameById(
  gameId: string,
): Promise<GameWithPlayers | null> {
  return prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });
}

export async function joinRoomTransaction(
  userId: string,
  gameId: string,
): Promise<OperationResult<{ gameId: string }>> {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: { roomCode: true },
  });
  if (!game?.roomCode) return { ok: false, error: "Room not found." };
  return joinRoomByCode(userId, game.roomCode);
}

export { errorMessage, isUniqueViolation, TX_OPTIONS, STARTING_FEN };
