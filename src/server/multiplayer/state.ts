import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { STARTING_FEN, ChessGame, uciToMoveInput } from "@/modules/chess/game";
import type { PieceType } from "@/modules/chess/types";
import {
  PRESENCE_WINDOW_MS,
  resultLabel,
  terminationLabel,
  viewerColorFor,
} from "@/modules/multiplayer/logic";
import type {
  MultiplayerGameState,
  MultiplayerMoveInfo,
  MultiplayerPlayerInfo,
  ViewerRole,
} from "@/modules/multiplayer/types";
import {
  getTimeControlByClock,
  type MultiplayerColor,
} from "@/modules/multiplayer/types";

export const playerSummarySelect = {
  id: true,
  username: true,
  lastSeenAt: true,
  profile: { select: { displayName: true, avatarUrl: true } },
  settings: { select: { showOnlineStatus: true } },
} satisfies Prisma.UserSelect;

export const gameWithPlayersInclude = {
  whitePlayer: { select: playerSummarySelect },
  blackPlayer: { select: playerSummarySelect },
  moves: {
    select: {
      ply: true,
      san: true,
      uci: true,
      clockMsRemaining: true,
      createdAt: true,
    },
    orderBy: { ply: "asc" },
  },
} satisfies Prisma.GameInclude;

export type PlayerSummary = Prisma.UserGetPayload<{
  select: typeof playerSummarySelect;
}>;

export type GameWithPlayers = Prisma.GameGetPayload<{
  include: typeof gameWithPlayersInclude;
}>;

export interface ReplayedMove {
  ply: number;
  moveNumber: number;
  color: MultiplayerColor;
  san: string;
  uci: string;
  from: string;
  to: string;
}

export interface ReplayResult {
  fen: string;
  turn: MultiplayerColor;
  inCheck: boolean;
  checkSquare: string | null;
  lastMove: { from: string; to: string } | null;
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
  moves: ReplayedMove[];
}

export function replayChessGame(
  moves: readonly { ply: number; uci: string }[],
  initialFen: string = STARTING_FEN,
): ChessGame {
  const game = new ChessGame(initialFen);
  const sorted = [...moves].sort((a, b) => a.ply - b.ply);
  for (const stored of sorted) {
    const input = uciToMoveInput(stored.uci);
    if (!input) {
      throw new Error(`Stored move ${stored.ply} has invalid UCI "${stored.uci}".`);
    }
    const result = game.tryMove(input);
    if (!result.ok) {
      throw new Error(`Stored move ${stored.ply} "${stored.uci}" is not legal.`);
    }
  }
  return game;
}

export function replayStoredMoves(
  moves: readonly { ply: number; uci: string }[],
  initialFen: string = STARTING_FEN,
): ReplayResult {
  const game = new ChessGame(initialFen);
  const replayed: ReplayedMove[] = [];
  const sorted = [...moves].sort((a, b) => a.ply - b.ply);
  for (const stored of sorted) {
    const input = uciToMoveInput(stored.uci);
    if (!input) {
      throw new Error(`Stored move ${stored.ply} has invalid UCI "${stored.uci}".`);
    }
    const result = game.tryMove(input);
    if (!result.ok || !result.move) {
      throw new Error(`Stored move ${stored.ply} "${stored.uci}" is not legal.`);
    }
    const record = result.move;
    replayed.push({
      ply: stored.ply,
      moveNumber: record.moveNumber,
      color: record.color,
      san: record.san,
      uci: record.uci,
      from: record.from,
      to: record.to,
    });
  }
  const history = game.history();
  const last = history[history.length - 1] ?? null;
  const captured = game.capturedPieces();
  return {
    fen: game.fen,
    turn: game.turn,
    inCheck: game.status.isCheck,
    checkSquare: game.checkedKingSquare(),
    lastMove: last ? { from: last.from, to: last.to } : null,
    capturedByWhite: captured.byWhite,
    capturedByBlack: captured.byBlack,
    moves: replayed,
  };
}

export function replayToFen(
  moves: readonly { ply: number; uci: string }[],
  upToPly: number,
): string {
  const game = new ChessGame(STARTING_FEN);
  const sorted = [...moves].sort((a, b) => a.ply - b.ply);
  for (const stored of sorted) {
    if (stored.ply > upToPly) break;
    const input = uciToMoveInput(stored.uci);
    if (!input) continue;
    const result = game.tryMove(input);
    if (!result.ok) break;
  }
  return game.fen;
}

function updateablePresence(
  player: { settings: { showOnlineStatus: boolean } | null } | null,
): boolean {
  return player?.settings?.showOnlineStatus !== false;
}

export function toPlayerInfo(
  player: PlayerSummary | null,
  ready: boolean,
  viewerId: string,
  nowMs: number,
): MultiplayerPlayerInfo | null {
  if (!player) return null;
  const isViewer = player.id === viewerId;
  const hidden = !updateablePresence(player);
  const actuallyConnected =
    player.lastSeenAt !== null &&
    nowMs - player.lastSeenAt.getTime() <= PRESENCE_WINDOW_MS;
  return {
    id: player.id,
    username: player.username,
    displayName: player.profile?.displayName ?? player.username,
    connected: hidden && !isViewer ? false : actuallyConnected,
    presenceHidden: hidden,
    ready,
    isViewer,
  };
}

export function emptyPlayerInfo(
  ready: boolean,
): MultiplayerPlayerInfo {
  return {
    id: null,
    username: null,
    displayName: null,
    connected: false,
    presenceHidden: false,
    ready,
    isViewer: false,
  };
}

export function viewerRoleForGame(
  game: { whitePlayerId: string | null; blackPlayerId: string | null },
  viewerId: string,
): ViewerRole {
  const color = viewerColorFor(viewerId, game.whitePlayerId, game.blackPlayerId);
  return color ?? "spectator";
}

export function safeEqualSecret(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

export function canViewGame(
  game: {
    hostId?: string | null;
    whitePlayerId: string | null;
    blackPlayerId: string | null;
    isPublic: boolean;
    spectatorCode: string | null;
  },
  viewerId: string,
  suppliedSpectatorCode: string | null,
): boolean {
  if (
    game.hostId === viewerId ||
    game.whitePlayerId === viewerId ||
    game.blackPlayerId === viewerId
  ) {
    return true;
  }
  if (game.isPublic) return true;
  if (game.spectatorCode && suppliedSpectatorCode) {
    return safeEqualSecret(game.spectatorCode, suppliedSpectatorCode);
  }
  return false;
}

export function buildGameState(
  game: GameWithPlayers,
  viewerId: string,
  now: Date = new Date(),
): MultiplayerGameState {
  const replay = replayStoredMoves(game.moves);
  const nowMs = now.getTime();
  const viewerRole = viewerRoleForGame(game, viewerId);
  const viewerIsHost = game.hostId === viewerId;
  const moves: MultiplayerMoveInfo[] = game.moves.map((move, index) => {
    const replayed = replay.moves[index];
    const from = move.uci.slice(0, 2);
    const to = move.uci.slice(2, 4);
    return {
      ply: move.ply,
      moveNumber: replayed?.moveNumber ?? Math.ceil(move.ply / 2),
      color:
        replayed?.color ??
        (move.ply % 2 === 1 ? ("white" as const) : ("black" as const)),
      san: move.san,
      uci: move.uci,
      from,
      to,
      clockMsRemaining: move.clockMsRemaining,
      createdAt: move.createdAt.toISOString(),
    };
  });
  const lastMove =
    replay.lastMove ??
    (moves.length > 0
      ? { from: moves[moves.length - 1].from, to: moves[moves.length - 1].to }
      : null);
  const baseSeconds = game.timeControlBaseSeconds;

  return {
    id: game.id,
    roomCode: game.roomCode,
    spectatorCode:
      viewerRole === "spectator" && !viewerIsHost ? null : game.spectatorCode,
    isPublic: game.isPublic,
    status: game.status,
    result: game.result,
    resultLabel: resultLabel(game.result),
    termination: game.termination,
    terminationLabel: terminationLabel(game.termination),
    rated: game.rated,
    timeControl: getTimeControlByClock(
      game.timeControlBaseSeconds,
      game.timeControlIncrementSeconds,
    ),
    initialFen: STARTING_FEN,
    fen: replay.fen,
    finalFen: game.finalFen,
    pgn: game.pgn,
    hostId: game.hostId,
    viewerIsHost,
    turn: replay.turn,
    inCheck: replay.inCheck,
    checkSquare: replay.checkSquare,
    lastMove,
    moves,
    white:
      toPlayerInfo(game.whitePlayer, game.whiteReady, viewerId, nowMs) ??
      emptyPlayerInfo(game.whiteReady),
    black:
      toPlayerInfo(game.blackPlayer, game.blackReady, viewerId, nowMs) ??
      emptyPlayerInfo(game.blackReady),
    whiteTimeMs: game.whiteTimeMs,
    blackTimeMs: game.blackTimeMs,
    clockActive:
      game.status === "IN_PROGRESS" &&
      baseSeconds !== null &&
      game.turnStartedAt !== null,
    turnStartedAt: game.turnStartedAt?.toISOString() ?? null,
    serverNowMs: nowMs,
    createdAt: game.createdAt.toISOString(),
    startedAt: game.startedAt?.toISOString() ?? null,
    endedAt: game.endedAt?.toISOString() ?? null,
    expiresAt: game.expiresAt?.toISOString() ?? null,
    drawOfferedBy: game.drawOfferedBy,
    rematchRequestedBy: game.rematchRequestedBy,
    rematchGameId: game.rematchGameId,
    capturedByWhite: replay.capturedByWhite,
    capturedByBlack: replay.capturedByBlack,
    viewerRole,
  };
}
