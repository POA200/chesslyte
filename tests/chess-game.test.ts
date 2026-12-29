import { describe, expect, it } from "vitest";
import {
  ChessGame,
  STARTING_FEN,
  getCheckedKingSquare,
  getLegalMoves,
  getStatusForFen,
  parseUciMove,
  pvToSan,
  uciToSan,
  validateFen,
} from "@/modules/chess/game";

describe("ChessGame rules", () => {
  it("initializes the starting position with 20 legal moves", () => {
    const game = new ChessGame();
    expect(game.fen).toBe(STARTING_FEN);
    expect(game.turn).toBe("white");
    expect(game.legalMoves()).toHaveLength(20);
    expect(game.status.isGameOver).toBe(false);
  });

  it("accepts legal moves and rejects illegal moves", () => {
    const game = new ChessGame();
    const legal = game.tryMove({ from: "e2", to: "e4" });
    expect(legal.ok).toBe(true);
    expect(legal.move?.san).toBe("e4");
    expect(legal.move?.uci).toBe("e2e4");
    expect(legal.move?.piece).toBe("pawn");
    expect(legal.move?.color).toBe("white");
    expect(game.fen).toBe(
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    );

    const illegal = game.tryMove({ from: "e4", to: "e5" });
    expect(illegal.ok).toBe(false);
    expect(illegal.error).toBeTruthy();
    expect(game.history()).toHaveLength(1);

    // Wrong side to move
    const wrongColor = game.tryMove({ from: "d2", to: "d4" });
    expect(wrongColor.ok).toBe(false);
  });

  it("detects check, checkmate, and the checked king square", () => {
    const game = new ChessGame();
    for (const move of [
      { from: "f2", to: "f3" },
      { from: "e7", to: "e5" },
      { from: "g2", to: "g4" },
    ] as const) {
      expect(game.tryMove(move).ok).toBe(true);
    }
    const check = game.tryMove({ from: "d8", to: "h4" });
    expect(check.ok).toBe(true);
    expect(check.move?.san).toBe("Qh4#");
    expect(check.move?.isCheckmate).toBe(true);
    expect(game.status.isCheckmate).toBe(true);
    expect(game.status.winner).toBe("black");
    expect(game.status.reason).toBe("checkmate");
    expect(game.status.label).toContain("Black wins");
    expect(game.checkedKingSquare()).toBe("e1");
    expect(game.legalMoves()).toHaveLength(0);

    // A check that is not mate
    const checkOnly = new ChessGame();
    checkOnly.loadFen("4k3/8/8/8/8/8/4R3/4K3 b - - 0 1");
    expect(checkOnly.status.isCheck).toBe(true);
    expect(checkOnly.status.isCheckmate).toBe(false);
    expect(checkOnly.checkedKingSquare()).toBe("e8");
  });

  it("detects stalemate", () => {
    const game = new ChessGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(game.status.isStalemate).toBe(true);
    expect(game.status.isDraw).toBe(true);
    expect(game.status.isGameOver).toBe(true);
    expect(game.status.winner).toBeNull();
    expect(game.status.reason).toBe("stalemate");
    expect(game.status.label).toContain("stalemate");
  });

  it("detects insufficient material draws", () => {
    const kingsOnly = new ChessGame("8/8/8/4k3/8/8/4K3/8 w - - 0 1");
    expect(kingsOnly.status.isInsufficientMaterial).toBe(true);
    expect(kingsOnly.status.reason).toBe("insufficient-material");
    expect(kingsOnly.status.isDraw).toBe(true);

    const bishopEnding = new ChessGame("8/8/8/4k3/8/8/4K3/5B2 w - - 0 1");
    expect(bishopEnding.status.isInsufficientMaterial).toBe(true);
    expect(bishopEnding.status.reason).toBe("insufficient-material");

    const rookEnding = new ChessGame("8/8/8/4k3/8/8/4K3/7R w - - 0 1");
    expect(rookEnding.status.isInsufficientMaterial).toBe(false);
  });

  it("detects threefold repetition", () => {
    const game = new ChessGame();
    const shuffles = [
      { from: "g1", to: "f3" },
      { from: "g8", to: "f6" },
      { from: "f3", to: "g1" },
      { from: "f6", to: "g8" },
      { from: "g1", to: "f3" },
      { from: "g8", to: "f6" },
      { from: "f3", to: "g1" },
      { from: "f6", to: "g8" },
    ] as const;
    for (const move of shuffles) {
      expect(game.tryMove(move).ok).toBe(true);
    }
    expect(game.status.isThreefoldRepetition).toBe(true);
    expect(game.status.reason).toBe("threefold-repetition");
    expect(game.status.isDraw).toBe(true);
  });

  it("detects the fifty-move rule", () => {
    const game = new ChessGame("8/8/4k3/8/8/2K5/8/7R w - - 99 1");
    const result = game.tryMove({ from: "h1", to: "h2" });
    expect(result.ok).toBe(true);
    expect(game.status.isFiftyMoveRule).toBe(true);
    expect(game.status.reason).toBe("fifty-move-rule");
    expect(game.status.isDraw).toBe(true);
  });

  it("supports kingside and queenside castling and forbids castling through check", () => {
    const game = new ChessGame("r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1");
    const castleMoves = game
      .legalMoves("e1")
      .filter((move) => move.isCastle);
    expect(castleMoves.map((move) => move.to).sort()).toEqual(["c1", "g1"]);

    const kingside = game.tryMove({ from: "e1", to: "g1" });
    expect(kingside.ok).toBe(true);
    expect(kingside.move?.isCastle).toBe("kingside");
    expect(kingside.move?.san).toBe("O-O");
    expect(game.legalMoves("e8").some((m) => m.from === "e8" && m.to === "c8")).toBe(
      true,
    );

    const queenside = game.tryMove({ from: "e8", to: "c8" });
    expect(queenside.ok).toBe(true);
    expect(queenside.move?.isCastle).toBe("queenside");
    expect(queenside.move?.san).toBe("O-O-O");

    const blocked = new ChessGame(
      "r3k2r/pppppppp/8/8/8/5r2/PPPPP1PP/R3K2R w KQkq - 0 1",
    );
    expect(blocked.tryMove({ from: "e1", to: "g1" }).ok).toBe(false);
    expect(blocked.tryMove({ from: "e1", to: "c1" }).ok).toBe(true);
  });

  it("handles en passant captures", () => {
    const game = new ChessGame();
    for (const move of [
      { from: "e2", to: "e4" },
      { from: "a7", to: "a6" },
      { from: "e4", to: "e5" },
      { from: "d7", to: "d5" },
    ] as const) {
      expect(game.tryMove(move).ok).toBe(true);
    }
    const enPassant = game.tryMove({ from: "e5", to: "d6" });
    expect(enPassant.ok).toBe(true);
    expect(enPassant.move?.isEnPassant).toBe(true);
    expect(enPassant.move?.san).toBe("exd6");
    expect(enPassant.move?.captured).toBe("pawn");
    expect(game.fen).toContain("p2P4");
  });

  it("handles promotion moves and promotion piece selection", () => {
    const game = new ChessGame("8/P6k/8/8/8/8/8/7K w - - 0 1");
    const promotionMoves = getLegalMoves(game.fen, "a7");
    expect(promotionMoves).toHaveLength(4);
    expect(promotionMoves.every((move) => move.isPromotion)).toBe(true);
    expect(promotionMoves.map((move) => move.promotion).sort()).toEqual([
      "bishop",
      "knight",
      "queen",
      "rook",
    ]);

    const queen = game.tryMove({
      from: "a7",
      to: "a8",
      promotion: "queen",
    });
    expect(queen.ok).toBe(true);
    expect(queen.move?.san).toBe("a8=Q");
    expect(queen.move?.uci).toBe("a7a8q");
    expect(queen.move?.promotion).toBe("queen");
    expect(game.fen.startsWith("Q7/7k")).toBe(true);

    const knightGame = new ChessGame("8/P6k/8/8/8/8/8/7K w - - 0 1");
    const knight = knightGame.tryMove({
      from: "a7",
      to: "a8",
      promotion: "knight",
    });
    expect(knight.ok).toBe(true);
    expect(knight.move?.san).toBe("a8=N");
  });

  it("supports undo and redo with redo cleared by new moves", () => {
    const game = new ChessGame();
    game.tryMove({ from: "e2", to: "e4" });
    game.tryMove({ from: "e7", to: "e5" });
    expect(game.canUndo()).toBe(true);
    expect(game.canRedo()).toBe(false);

    const undone = game.undo();
    expect(undone?.san).toBe("e5");
    expect(undone?.ply).toBe(2);
    expect(game.canRedo()).toBe(true);
    expect(game.history()).toHaveLength(1);

    const redone = game.redo();
    expect(redone?.san).toBe("e5");
    expect(game.history()).toHaveLength(2);

    game.undo();
    game.tryMove({ from: "c7", to: "c5" });
    expect(game.canRedo()).toBe(false);
    expect(game.redo()).toBeNull();
  });

  it("derives captured pieces and material advantage", () => {
    const game = new ChessGame();
    for (const move of [
      { from: "e2", to: "e4" },
      { from: "d7", to: "d5" },
      { from: "e4", to: "d5" },
      { from: "d8", to: "d5" },
      { from: "b1", to: "c3" },
      { from: "d5", to: "a2" },
      { from: "a1", to: "a2" },
    ] as const) {
      expect(game.tryMove(move).ok).toBe(true);
    }
    const captured = game.capturedPieces();
    expect(captured.byWhite).toEqual(["queen", "pawn"]);
    expect(captured.byBlack).toEqual(["pawn", "pawn"]);
    expect(captured.whiteMaterial).toBe(10);
    expect(captured.blackMaterial).toBe(2);
    expect(captured.whiteAdvantage).toBe(8);
  });

  it("loads and exports FEN, rejecting invalid FEN", () => {
    const game = new ChessGame();
    game.loadFen("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1");
    expect(game.fen).toBe("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1");
    expect(game.legalMoves().map((m) => m.san)).toContain("e4");
    expect(() => game.loadFen("not a fen")).toThrow();
    expect(validateFen("not a fen").ok).toBe(false);
    expect(validateFen(STARTING_FEN).ok).toBe(true);
  });

  it("includes SetUp/FEN headers when exporting PGN from a custom position", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const game = new ChessGame(fen);
    expect(game.exportPgn()).toContain('[SetUp "1"]');
    expect(game.exportPgn()).toContain(`[FEN "${fen}"]`);
    game.tryMove({ from: "e2", to: "e4" });
    const pgn = game.exportPgn();
    expect(pgn).toContain(`[FEN "${fen}"]`);
    expect(pgn).toContain("1. e4");

    const loaded = new ChessGame();
    loaded.loadFen(fen);
    expect(loaded.exportPgn()).toContain(`[FEN "${fen}"]`);
    loaded.reset();
    expect(loaded.exportPgn()).not.toContain("[FEN ");
  });

  it("imports and exports PGN", () => {
    const game = new ChessGame();
    game.loadPgn("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6");
    expect(game.history().map((move) => move.san)).toEqual([
      "e4",
      "e5",
      "Nf3",
      "Nc6",
      "Bb5",
      "a6",
    ]);
    expect(game.lastMove()?.from).toBe("a7");
    expect(game.lastMove()?.to).toBe("a6");
    const pgn = game.exportPgn();
    expect(pgn).toContain("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6");
    expect(() => new ChessGame().loadPgn("this is not valid pgn @@")).toThrow();
    expect(() => game.loadPgn("1. e4 e5 2. Qxf7")).toThrow();
  });

  it("resets to the starting position and clears redo", () => {
    const game = new ChessGame();
    game.tryMove({ from: "e2", to: "e4" });
    game.undo();
    expect(game.canRedo()).toBe(true);
    game.reset();
    expect(game.fen).toBe(STARTING_FEN);
    expect(game.canRedo()).toBe(false);
    expect(game.history()).toHaveLength(0);
  });
});

describe("chess notation helpers", () => {
  it("parses UCI moves including promotions", () => {
    expect(parseUciMove("e2e4")).toEqual({ from: "e2", to: "e4" });
    expect(parseUciMove("a7a8q")).toEqual({
      from: "a7",
      to: "a8",
      promotion: "queen",
    });
    expect(parseUciMove("e2e9")).toBeNull();
    expect(parseUciMove("")).toBeNull();
  });

  it("converts UCI moves and principal variations to SAN", () => {
    expect(uciToSan(STARTING_FEN, "e2e4")).toBe("e4");
    expect(uciToSan(STARTING_FEN, "g1f3")).toBe("Nf3");
    expect(uciToSan(STARTING_FEN, "e2e5")).toBeNull();
    expect(
      pvToSan(STARTING_FEN, ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5"]),
    ).toEqual(["e4", "e5", "Nf3", "Nc6", "Bb5"]);
    expect(
      pvToSan(STARTING_FEN, ["e2e4", "e2e5", "g1f3"]),
    ).toEqual(["e4"]);
  });

  it("exposes status and checked king helpers for FEN strings", () => {
    expect(getStatusForFen(STARTING_FEN).isGameOver).toBe(false);
    expect(
      getStatusForFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").isStalemate,
    ).toBe(true);
    expect(
      getCheckedKingSquare("4k3/8/8/8/8/8/4R3/4K3 b - - 0 1"),
    ).toBe("e8");
    expect(getCheckedKingSquare(STARTING_FEN)).toBeNull();
  });
});
