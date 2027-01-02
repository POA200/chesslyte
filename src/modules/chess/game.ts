import {
  Chess,
  validateFen as validateFenWithChessJs,
  type Move as ChessJsMove,
  type Square as ChessJsSquare,
} from "chess.js";
import type { PieceColor, PieceType, Square } from "./types";

export const STARTING_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export type PromotionPiece = "queen" | "rook" | "bishop" | "knight";

export const PROMOTION_PIECES: readonly PromotionPiece[] = [
  "queen",
  "rook",
  "bishop",
  "knight",
];

export interface MoveInput {
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
}

export interface LegalMove {
  from: Square;
  to: Square;
  san: string;
  promotion: PromotionPiece | null;
  isCapture: boolean;
  isPromotion: boolean;
  isEnPassant: boolean;
  isCastle: "kingside" | "queenside" | null;
}

export interface GameMoveRecord {
  /** 1-based ply within the current game. */
  ply: number;
  moveNumber: number;
  color: PieceColor;
  from: Square;
  to: Square;
  san: string;
  lan: string;
  /** Long algebraic notation in UCI form, e.g. `e2e4` or `e7e8q`. */
  uci: string;
  piece: PieceType;
  captured: PieceType | null;
  capturedColor: PieceColor | null;
  promotion: PromotionPiece | null;
  isCapture: boolean;
  isCheck: boolean;
  isCheckmate: boolean;
  isCastle: "kingside" | "queenside" | null;
  isEnPassant: boolean;
  fenBefore: string;
  fenAfter: string;
}

export type GameOverReason =
  | "checkmate"
  | "stalemate"
  | "threefold-repetition"
  | "fifty-move-rule"
  | "insufficient-material"
  | "draw";

export interface GameStatus {
  isCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isThreefoldRepetition: boolean;
  isFiftyMoveRule: boolean;
  isInsufficientMaterial: boolean;
  isDraw: boolean;
  isGameOver: boolean;
  winner: PieceColor | null;
  reason: GameOverReason | null;
  label: string;
}

export interface CapturedMaterial {
  byWhite: PieceType[];
  byBlack: PieceType[];
  whiteMaterial: number;
  blackMaterial: number;
  /** Positive when White is ahead on captured material. */
  whiteAdvantage: number;
}

export interface MoveAttemptResult {
  ok: boolean;
  move?: GameMoveRecord;
  error?: string;
}

const SYMBOL_TO_TYPE: Record<string, PieceType> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

const SYMBOL_TO_PROMOTION: Record<string, PromotionPiece> = {
  q: "queen",
  r: "rook",
  b: "bishop",
  n: "knight",
};

const PROMOTION_TO_SYMBOL: Record<PromotionPiece, "q" | "r" | "b" | "n"> = {
  queen: "q",
  rook: "r",
  bishop: "b",
  knight: "n",
};

const PIECE_VALUES: Record<PieceType, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
};

export const PIECE_VALUE = PIECE_VALUES;

export function oppositeColor(color: PieceColor): PieceColor {
  return color === "white" ? "black" : "white";
}

export function promotionToSymbol(
  promotion: PromotionPiece,
): "q" | "r" | "b" | "n" {
  return PROMOTION_TO_SYMBOL[promotion];
}

export function symbolToPromotion(
  symbol: string,
): PromotionPiece | null {
  return SYMBOL_TO_PROMOTION[symbol.toLowerCase()] ?? null;
}

export function chessColorToColor(color: "w" | "b"): PieceColor {
  return color === "w" ? "white" : "black";
}

export function sideToMoveFromFen(fen: string): PieceColor {
  return fen.split(" ")[1] === "b" ? "black" : "white";
}

export function isValidFen(fen: string): boolean {
  return validateFenWithChessJs(fen).ok;
}

export function validateFen(fen: string): { ok: boolean; error?: string } {
  const result = validateFenWithChessJs(fen);
  if (result.ok) return { ok: true };
  return { ok: false, error: result.error ?? "Invalid FEN." };
}

function toSquare(square: ChessJsSquare): Square {
  return square as Square;
}

function legalMoveFromChessJs(move: ChessJsMove): LegalMove {
  return {
    from: toSquare(move.from),
    to: toSquare(move.to),
    san: move.san,
    promotion: move.promotion
      ? symbolToPromotion(move.promotion)
      : null,
    isCapture: move.isCapture(),
    isPromotion: move.isPromotion(),
    isEnPassant: move.isEnPassant(),
    isCastle: move.isKingsideCastle()
      ? "kingside"
      : move.isQueensideCastle()
        ? "queenside"
        : null,
  };
}

export function getLegalMoves(fen: string, from?: Square): LegalMove[] {
  try {
    const chess = new Chess(fen);
    const moves = from
      ? chess.moves({ verbose: true, square: from as ChessJsSquare })
      : chess.moves({ verbose: true });
    return moves.map(legalMoveFromChessJs);
  } catch {
    return [];
  }
}

export function getCapturedMaterial(
  moves: readonly GameMoveRecord[],
): CapturedMaterial {
  const byWhite: PieceType[] = [];
  const byBlack: PieceType[] = [];

  for (const move of moves) {
    if (!move.captured) continue;
    if (move.color === "white") {
      byWhite.push(move.captured);
    } else {
      byBlack.push(move.captured);
    }
  }

  const sortByValue = (pieces: PieceType[]) =>
    [...pieces].sort((a, b) => PIECE_VALUES[b] - PIECE_VALUES[a]);

  const sortedWhite = sortByValue(byWhite);
  const sortedBlack = sortByValue(byBlack);
  const whiteMaterial = sortedWhite.reduce(
    (total, piece) => total + PIECE_VALUES[piece],
    0,
  );
  const blackMaterial = sortedBlack.reduce(
    (total, piece) => total + PIECE_VALUES[piece],
    0,
  );

  return {
    byWhite: sortedWhite,
    byBlack: sortedBlack,
    whiteMaterial,
    blackMaterial,
    whiteAdvantage: whiteMaterial - blackMaterial,
  };
}

export function recordFromChessJsMove(
  move: ChessJsMove,
  index: number,
): GameMoveRecord {
  const after = new Chess(move.after, { skipValidation: true });
  const captured = move.captured ? SYMBOL_TO_TYPE[move.captured] : null;
  const color = chessColorToColor(move.color);
  const promotion = move.promotion
    ? symbolToPromotion(move.promotion)
    : null;

  return {
    ply: index + 1,
    moveNumber: Number.parseInt(move.before.split(" ")[5] ?? "1", 10) || 1,
    color,
    from: toSquare(move.from),
    to: toSquare(move.to),
    san: move.san,
    lan: move.lan,
    uci: `${move.from}${move.to}${move.promotion ?? ""}`,
    piece: SYMBOL_TO_TYPE[move.piece],
    captured,
    capturedColor: captured ? oppositeColor(color) : null,
    promotion,
    isCapture: move.isCapture(),
    isCheck: after.isCheck(),
    isCheckmate: after.isCheckmate(),
    isCastle: move.isKingsideCastle()
      ? "kingside"
      : move.isQueensideCastle()
        ? "queenside"
        : null,
    isEnPassant: move.isEnPassant(),
    fenBefore: move.before,
    fenAfter: move.after,
  };
}

export function getGameStatus(chess: Chess): GameStatus {
  const isCheck = chess.isCheck();
  const isCheckmate = chess.isCheckmate();
  const isStalemate = chess.isStalemate();
  const isThreefoldRepetition = chess.isThreefoldRepetition();
  const isFiftyMoveRule = chess.isDrawByFiftyMoves();
  const isInsufficientMaterial = chess.isInsufficientMaterial();
  const isDraw = chess.isDraw();
  const isGameOver = chess.isGameOver();
  const sideToMove = chessColorToColor(chess.turn());

  if (isCheckmate) {
    const winner = oppositeColor(sideToMove);
    return {
      isCheck,
      isCheckmate,
      isStalemate,
      isThreefoldRepetition,
      isFiftyMoveRule,
      isInsufficientMaterial,
      isDraw: false,
      isGameOver: true,
      winner,
      reason: "checkmate",
      label: `Checkmate — ${winner === "white" ? "White" : "Black"} wins`,
    };
  }

  if (isStalemate) {
    return {
      isCheck,
      isCheckmate,
      isStalemate,
      isThreefoldRepetition,
      isFiftyMoveRule,
      isInsufficientMaterial,
      isDraw: true,
      isGameOver: true,
      winner: null,
      reason: "stalemate",
      label: "Draw — stalemate",
    };
  }

  if (isInsufficientMaterial) {
    return {
      isCheck,
      isCheckmate,
      isStalemate,
      isThreefoldRepetition,
      isFiftyMoveRule,
      isInsufficientMaterial,
      isDraw: true,
      isGameOver: true,
      winner: null,
      reason: "insufficient-material",
      label: "Draw — insufficient material",
    };
  }

  if (isThreefoldRepetition) {
    return {
      isCheck,
      isCheckmate,
      isStalemate,
      isThreefoldRepetition,
      isFiftyMoveRule,
      isInsufficientMaterial,
      isDraw: true,
      isGameOver: true,
      winner: null,
      reason: "threefold-repetition",
      label: "Draw — threefold repetition",
    };
  }

  if (isFiftyMoveRule) {
    return {
      isCheck,
      isCheckmate,
      isStalemate,
      isThreefoldRepetition,
      isFiftyMoveRule,
      isInsufficientMaterial,
      isDraw: true,
      isGameOver: true,
      winner: null,
      reason: "fifty-move-rule",
      label: "Draw — fifty-move rule",
    };
  }

  if (isDraw) {
    return {
      isCheck,
      isCheckmate,
      isStalemate,
      isThreefoldRepetition,
      isFiftyMoveRule,
      isInsufficientMaterial,
      isDraw: true,
      isGameOver: true,
      winner: null,
      reason: "draw",
      label: "Draw",
    };
  }

  return {
    isCheck,
    isCheckmate,
    isStalemate,
    isThreefoldRepetition,
    isFiftyMoveRule,
    isInsufficientMaterial,
    isDraw: false,
    isGameOver,
    winner: null,
    reason: null,
    label: isCheck
      ? `Check — ${sideToMove === "white" ? "White" : "Black"} to move`
      : `${sideToMove === "white" ? "White" : "Black"} to move`,
  };
}

/**
 * Stateful wrapper around chess.js that adds redo history, rich move records,
 * captured material, status reporting, and FEN/PGN import/export.
 * Rules (castling, en passant, promotion, draws, checkmate, repetition) are
 * delegated entirely to chess.js.
 */
export class ChessGame {
  private chess: Chess;
  private redoStack: MoveInput[] = [];
  private startFen: string;

  constructor(fen: string = STARTING_FEN) {
    const normalizedFen = fen.trim();
    this.chess = new Chess(normalizedFen);
    this.startFen = normalizedFen;
    this.syncStartHeaders();
  }

  private syncStartHeaders(): void {
    if (this.startFen !== STARTING_FEN) {
      this.chess.setHeader("SetUp", "1");
      this.chess.setHeader("FEN", this.startFen);
    } else {
      this.chess.removeHeader("SetUp");
      this.chess.removeHeader("FEN");
    }
  }

  get fen(): string {
    return this.chess.fen();
  }

  get turn(): PieceColor {
    return chessColorToColor(this.chess.turn());
  }

  get isGameOver(): boolean {
    return this.chess.isGameOver();
  }

  get status(): GameStatus {
    return getGameStatus(this.chess);
  }

  legalMoves(from?: Square): LegalMove[] {
    const moves = from
      ? this.chess.moves({ verbose: true, square: from as ChessJsSquare })
      : this.chess.moves({ verbose: true });
    return moves.map(legalMoveFromChessJs);
  }

  history(): GameMoveRecord[] {
    return this.chess
      .history({ verbose: true })
      .map((move, index) => recordFromChessJsMove(move, index));
  }

  lastMove(): GameMoveRecord | null {
    const history = this.chess.history({ verbose: true });
    const last = history[history.length - 1];
    return last ? recordFromChessJsMove(last, history.length - 1) : null;
  }

  capturedPieces(): CapturedMaterial {
    return getCapturedMaterial(this.history());
  }

  checkedKingSquare(): Square | null {
    if (!this.chess.isCheck()) return null;
    const kingColor = this.chess.turn();
    for (const row of this.chess.board()) {
      for (const piece of row) {
        if (piece && piece.type === "k" && piece.color === kingColor) {
          return toSquare(piece.square);
        }
      }
    }
    return null;
  }

  canUndo(): boolean {
    return this.chess.history().length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  tryMove(input: MoveInput): MoveAttemptResult {
    try {
      const move = this.chess.move({
        from: input.from,
        to: input.to,
        promotion: input.promotion
          ? promotionToSymbol(input.promotion)
          : undefined,
      });
      this.redoStack = [];
      const historyLength = this.chess.history().length;
      return {
        ok: true,
        move: recordFromChessJsMove(move, historyLength - 1),
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Illegal move.",
      };
    }
  }

  makeMove(input: MoveInput): GameMoveRecord | null {
    return this.tryMove(input).move ?? null;
  }

  undo(): GameMoveRecord | null {
    const index = this.chess.history().length - 1;
    const undone = this.chess.undo();
    if (!undone) return null;
    this.redoStack.push({
      from: toSquare(undone.from),
      to: toSquare(undone.to),
      promotion: undone.promotion
        ? symbolToPromotion(undone.promotion) ?? undefined
        : undefined,
    });
    return recordFromChessJsMove(undone, index);
  }

  redo(): GameMoveRecord | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    try {
      this.chess.move({
        from: next.from,
        to: next.to,
        promotion: next.promotion
          ? promotionToSymbol(next.promotion)
          : undefined,
      });
      return this.lastMove();
    } catch {
      return null;
    }
  }

  reset(fen: string = STARTING_FEN): void {
    const normalizedFen = fen.trim();
    const next = new Chess(normalizedFen);
    this.chess = next;
    this.startFen = normalizedFen;
    this.redoStack = [];
    this.syncStartHeaders();
  }

  loadFen(fen: string): void {
    const normalizedFen = fen.trim();
    const next = new Chess(normalizedFen);
    this.chess = next;
    this.startFen = normalizedFen;
    this.redoStack = [];
    this.syncStartHeaders();
  }

  loadPgn(pgn: string): void {
    const next = new Chess();
    next.loadPgn(pgn, { strict: false });
    this.chess = next;
    this.redoStack = [];
    const headers = next.getHeaders();
    this.startFen = headers.FEN?.trim() || STARTING_FEN;
  }

  setHeader(key: string, value: string): void {
    this.chess.setHeader(key, value);
  }

  exportPgn(): string {
    return this.chess.pgn({ maxWidth: 80, newline: "\n" });
  }

  setHeaders(headers: Record<string, string>): void {
    for (const [key, value] of Object.entries(headers)) {
      this.chess.setHeader(key, value);
    }
  }

  getHeaders(): Record<string, string> {
    return this.chess.getHeaders();
  }
}

export function tryMoveOnFen(
  fen: string,
  input: MoveInput,
): MoveAttemptResult {
  try {
    const game = new ChessGame(fen);
    return game.tryMove(input);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Invalid position.",
    };
  }
}

export function getStatusForFen(fen: string): GameStatus {
  return getGameStatus(new Chess(fen));
}

export function getCheckedKingSquare(fen: string): Square | null {
  try {
    return new ChessGame(fen).checkedKingSquare();
  } catch {
    return null;
  }
}

export type ParsedUciMove = MoveInput;

export function parseUciMove(uci: string): ParsedUciMove | null {
  const normalized = uci.trim().toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(normalized)) return null;
  const from = normalized.slice(0, 2) as Square;
  const to = normalized.slice(2, 4) as Square;
  const promotionChar = normalized[4];
  const promotion = promotionChar
    ? symbolToPromotion(promotionChar)
    : undefined;
  return { from, to, ...(promotion ? { promotion } : {}) };
}

export function uciToMoveInput(uci: string): MoveInput | null {
  return parseUciMove(uci);
}

export function moveInputToUci(input: MoveInput): string {
  return `${input.from}${input.to}${
    input.promotion ? promotionToSymbol(input.promotion) : ""
  }`;
}

export function uciToSan(fen: string, uci: string): string | null {
  const input = parseUciMove(uci);
  if (!input) return null;
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: input.from,
      to: input.to,
      promotion: input.promotion
        ? promotionToSymbol(input.promotion)
        : undefined,
    });
    return move.san;
  } catch {
    return null;
  }
}

/**
 * Converts a sequence of UCI moves into SAN for display, stopping at the
 * first move that is illegal from the given position.
 */
export function pvToSan(fen: string, pv: readonly string[]): string[] {
  try {
    const chess = new Chess(fen);
    const result: string[] = [];
    for (const uci of pv) {
      const input = parseUciMove(uci);
      if (!input) break;
      try {
        const move = chess.move({
          from: input.from,
          to: input.to,
          promotion: input.promotion
            ? promotionToSymbol(input.promotion)
            : undefined,
        });
        result.push(move.san);
      } catch {
        break;
      }
    }
    return result;
  } catch {
    return [];
  }
}
