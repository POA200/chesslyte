export type File = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h";

export type Rank = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8";

export type Square = `${File}${Rank}`;

export type PieceColor = "white" | "black";

export type PieceType = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";

export interface Piece {
  color: PieceColor;
  type: PieceType;
}

export interface Move {
  from: Square;
  to: Square;
  promotion?: "knight" | "bishop" | "rook" | "queen";
}

export type GameOutcome = "white" | "black" | "draw" | "*";

export interface CastlingRights {
  whiteKingside: boolean;
  whiteQueenside: boolean;
  blackKingside: boolean;
  blackQueenside: boolean;
}

export interface BoardPosition {
  squares: Readonly<Record<Square, Piece | null>>;
  sideToMove: PieceColor;
  castling: CastlingRights;
  enPassantTarget: Square | null;
  halfmoveClock: number;
  fullmoveNumber: number;
}
