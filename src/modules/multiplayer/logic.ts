import type {
  MultiplayerColor,
  MultiplayerResult,
  MultiplayerStatus,
} from "./types";

export const ROOM_EXPIRY_MS = 30 * 60 * 1000;
export const ABANDON_TIMEOUT_MS = 2 * 60 * 1000;
export const PRESENCE_WINDOW_MS = 15 * 1000;

export const TERMINATION_LABELS: Record<string, string> = {
  checkmate: "Checkmate",
  stalemate: "Stalemate",
  insufficient_material: "Insufficient material",
  threefold_repetition: "Threefold repetition",
  fifty_move_rule: "Fifty-move rule",
  draw: "Draw",
  draw_agreed: "Draw agreed",
  resignation: "Resignation",
  timeout: "Timeout",
  room_expired: "Room expired",
  abandoned: "Abandoned",
};

export function terminationLabel(termination: string | null): string | null {
  if (!termination) return null;
  return TERMINATION_LABELS[termination] ?? termination.replaceAll("_", " ");
}

export function resultLabel(result: MultiplayerResult): string | null {
  if (result === "WHITE_WIN") return "1-0";
  if (result === "BLACK_WIN") return "0-1";
  if (result === "DRAW") return "½-½";
  return null;
}

export function resultText(result: MultiplayerResult): string {
  return resultLabel(result) ?? "*";
}

export function pgnResult(result: MultiplayerResult): string {
  return resultLabel(result) ?? "*";
}

export function colorFromResult(
  result: MultiplayerResult,
): MultiplayerColor | "draw" | null {
  if (result === "WHITE_WIN") return "white";
  if (result === "BLACK_WIN") return "black";
  if (result === "DRAW") return "draw";
  return null;
}

export function formatClockMs(ms: number | null): string {
  if (ms === null) return "∞";
  const safe = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  if (ms < 20_000 && ms > 0) {
    return `${Math.floor(ms / 1000)}.${Math.floor((ms % 1000) / 100)}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function effectiveClockMs(
  remainingMs: number | null,
  turnActive: boolean,
  turnStartedAtMs: number | null,
  nowMs: number,
): number | null {
  if (remainingMs === null) return null;
  if (!turnActive || turnStartedAtMs === null) return Math.max(0, remainingMs);
  const elapsed = Math.max(0, nowMs - turnStartedAtMs);
  return Math.max(0, remainingMs - elapsed);
}

export function computeClockAfterMove(args: {
  remainingMs: number | null;
  turnStartedAtMs: number | null;
  incrementSeconds: number | null;
  nowMs: number;
}): { remainingMs: number | null; flagged: boolean } {
  if (args.remainingMs === null) return { remainingMs: null, flagged: false };
  const started = args.turnStartedAtMs ?? args.nowMs;
  const elapsed = Math.max(0, args.nowMs - started);
  const beforeIncrement = args.remainingMs - elapsed;
  if (beforeIncrement <= 0) return { remainingMs: 0, flagged: true };
  const incrementMs = (args.incrementSeconds ?? 0) * 1000;
  return { remainingMs: beforeIncrement + incrementMs, flagged: false };
}

export function isRoomExpired(
  status: MultiplayerStatus,
  expiresAt: Date | null,
  nowMs: number,
): boolean {
  return status === "PENDING" && expiresAt !== null && expiresAt.getTime() <= nowMs;
}

export function isAbandoned(args: {
  status: MultiplayerStatus;
  hasBothPlayers: boolean;
  whiteLastSeenAt: Date | null;
  blackLastSeenAt: Date | null;
  nowMs: number;
}): boolean {
  if (args.status !== "IN_PROGRESS" || !args.hasBothPlayers) return false;
  if (!args.whiteLastSeenAt || !args.blackLastSeenAt) return false;
  return (
    args.nowMs - args.whiteLastSeenAt.getTime() > ABANDON_TIMEOUT_MS &&
    args.nowMs - args.blackLastSeenAt.getTime() > ABANDON_TIMEOUT_MS
  );
}

export function viewerColorFor(
  userId: string,
  whitePlayerId: string | null,
  blackPlayerId: string | null,
): MultiplayerColor | null {
  if (whitePlayerId === userId) return "white";
  if (blackPlayerId === userId) return "black";
  return null;
}

export function otherColor(color: MultiplayerColor): MultiplayerColor {
  return color === "white" ? "black" : "white";
}

export function playerResultFor(
  color: MultiplayerColor,
  result: MultiplayerResult,
): "win" | "loss" | "draw" | null {
  if (!result) return null;
  if (result === "DRAW") return "draw";
  if (
    (color === "white" && result === "WHITE_WIN") ||
    (color === "black" && result === "BLACK_WIN")
  ) {
    return "win";
  }
  return "loss";
}

export const MAX_PLY = 600;
