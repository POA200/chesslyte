import { STARTING_FEN, type MoveInput } from "@/modules/chess/game";
import { ChessGame } from "@/modules/chess/game";

export class PgnImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PgnImportError";
  }
}

export interface ParsedPgnGame {
  /** Raw PGN passed to the parser. */
  pgn: string;
  headers: Record<string, string>;
  initialFen: string;
  moves: MoveInput[];
  sans: string[];
  uciMoves: string[];
  finalFen: string;
  white: string | null;
  black: string | null;
  result: string | null;
  event: string | null;
  date: string | null;
  moveCount: number;
}

/**
 * Parses and validates a complete PGN game with chess.js. Throws a
 * human-readable PgnImportError for empty, malformed, or illegal games.
 */
export function parsePgnGame(raw: string): ParsedPgnGame {
  const pgn = raw.trim();
  if (!pgn) {
    throw new PgnImportError("Paste a PGN or choose a PGN file to import.");
  }
  if (pgn.length > 500_000) {
    throw new PgnImportError("That PGN is too large to import.");
  }
  const game = new ChessGame();
  try {
    game.loadPgn(pgn);
  } catch (error) {
    const detail =
      error instanceof Error && error.message ? error.message : "malformed PGN";
    throw new PgnImportError(`Could not read that PGN: ${detail}`);
  }
  const headers = game.getHeaders();
  const history = game.history();
  if (history.length === 0) {
    throw new PgnImportError(
      "That PGN contains no legal moves. Paste a complete game to analyse.",
    );
  }
  const headerFen = headers.FEN?.trim();
  const initialFen =
    history[0]?.fenBefore ??
    (headerFen && headerFen.length > 0 ? headerFen : STARTING_FEN);
  const moves: MoveInput[] = history.map((move) => ({
    from: move.from,
    to: move.to,
    ...(move.promotion ? { promotion: move.promotion } : {}),
  }));
  return {
    pgn,
    headers,
    initialFen,
    moves,
    sans: history.map((move) => move.san),
    uciMoves: history.map((move) => move.uci),
    finalFen: history[history.length - 1]?.fenAfter ?? initialFen,
    white: headers.White ?? null,
    black: headers.Black ?? null,
    result: headers.Result ?? null,
    event: headers.Event ?? null,
    date: headers.Date ?? null,
    moveCount: history.length,
  };
}

export type PgnValidationResult =
  | { ok: true; game: ParsedPgnGame }
  | { ok: false; error: string };

export function validatePgn(raw: string): PgnValidationResult {
  try {
    return { ok: true, game: parsePgnGame(raw) };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not read that PGN.",
    };
  }
}

export function describePgnGame(game: ParsedPgnGame): string {
  const players =
    game.white || game.black
      ? `${game.white ?? "White"} vs ${game.black ?? "Black"}`
      : "Unknown players";
  return `${players} · ${game.moveCount} ${game.moveCount === 1 ? "ply" : "plies"}${
    game.result ? ` · ${game.result}` : ""
  }`;
}
