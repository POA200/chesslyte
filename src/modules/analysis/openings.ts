export interface OpeningBookEntry {
  eco: string;
  name: string;
  moves: readonly string[];
}

export interface OpeningMatch {
  eco: string;
  name: string;
  /** Number of plies of the game that matched this book line. */
  matchedPlies: number;
}

/**
 * A compact, curated opening book used to identify openings from the opening
 * moves of a game. Matching is by exact SAN prefix; entries are checked for
 * legality in `tests/analysis-review.test.ts`.
 */
export const OPENING_BOOK: readonly OpeningBookEntry[] = [
  // 1. e4 e5
  { eco: "C60", name: "Ruy Lopez", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5"] },
  {
    eco: "C65",
    name: "Ruy Lopez, Berlin Defense",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6"],
  },
  {
    eco: "C68",
    name: "Ruy Lopez, Exchange Variation",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Bxc6"],
  },
  {
    eco: "C78",
    name: "Ruy Lopez, Morphy Defense",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"],
  },
  {
    eco: "C84",
    name: "Ruy Lopez, Closed",
    moves: [
      "e4",
      "e5",
      "Nf3",
      "Nc6",
      "Bb5",
      "a6",
      "Ba4",
      "Nf6",
      "O-O",
      "Be7",
    ],
  },
  {
    eco: "C50",
    name: "Italian Game, Giuoco Piano",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"],
  },
  {
    eco: "C51",
    name: "Italian Game, Evans Gambit",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "b4"],
  },
  {
    eco: "C50",
    name: "Italian Game",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4"],
  },
  {
    eco: "C55",
    name: "Italian Game, Two Knights Defense",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"],
  },
  { eco: "C44", name: "Scotch Game", moves: ["e4", "e5", "Nf3", "Nc6", "d4"] },
  {
    eco: "C44",
    name: "Ponziani Opening",
    moves: ["e4", "e5", "Nf3", "Nc6", "c3"],
  },
  {
    eco: "C47",
    name: "Four Knights Game",
    moves: ["e4", "e5", "Nf3", "Nc6", "Nc3", "Nf6"],
  },
  { eco: "C42", name: "Petrov Defense", moves: ["e4", "e5", "Nf3", "Nf6"] },
  { eco: "C41", name: "Philidor Defense", moves: ["e4", "e5", "Nf3", "d6"] },
  {
    eco: "C33",
    name: "King's Gambit Accepted",
    moves: ["e4", "e5", "f4", "exf4"],
  },
  { eco: "C30", name: "King's Gambit", moves: ["e4", "e5", "f4"] },
  { eco: "C40", name: "Latvian Gambit", moves: ["e4", "e5", "Nf3", "f5"] },
  { eco: "C25", name: "Vienna Game", moves: ["e4", "e5", "Nc3"] },
  {
    eco: "C21",
    name: "Danish Gambit",
    moves: ["e4", "e5", "d4", "exd4", "c3"],
  },
  {
    eco: "C21",
    name: "Center Game",
    moves: ["e4", "e5", "d4", "exd4"],
  },
  { eco: "C23", name: "Bishop's Opening", moves: ["e4", "e5", "Bc4"] },
  // 1. e4 other replies
  { eco: "B10", name: "Caro-Kann Defense", moves: ["e4", "c6"] },
  {
    eco: "B12",
    name: "Caro-Kann Defense, Advance Variation",
    moves: ["e4", "c6", "d4", "d5", "e5"],
  },
  {
    eco: "B18",
    name: "Caro-Kann Defense, Classical Variation",
    moves: ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5"],
  },
  { eco: "B20", name: "Sicilian Defense", moves: ["e4", "c5"] },
  {
    eco: "B90",
    name: "Sicilian Defense, Najdorf Variation",
    moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6"],
  },
  {
    eco: "B70",
    name: "Sicilian Defense, Dragon Variation",
    moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6"],
  },
  {
    eco: "B56",
    name: "Sicilian Defense, Classical Variation",
    moves: ["e4", "c5", "Nf3", "Nc6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "d6"],
  },
  {
    eco: "B34",
    name: "Sicilian Defense, Accelerated Dragon",
    moves: ["e4", "c5", "Nf3", "Nc6", "d4", "cxd4", "Nxd4", "g6"],
  },
  {
    eco: "B31",
    name: "Sicilian Defense, Rossolimo Variation",
    moves: ["e4", "c5", "Nf3", "Nc6", "Bb5"],
  },
  {
    eco: "B51",
    name: "Sicilian Defense, Moscow Variation",
    moves: ["e4", "c5", "Nf3", "d6", "Bb5+"],
  },
  { eco: "B22", name: "Sicilian Defense, Alapin Variation", moves: ["e4", "c5", "c3"] },
  { eco: "B23", name: "Sicilian Defense, Closed", moves: ["e4", "c5", "Nc3"] },
  { eco: "B20", name: "Sicilian Defense, Open", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6"] },
  { eco: "C00", name: "French Defense", moves: ["e4", "e6"] },
  {
    eco: "C02",
    name: "French Defense, Advance Variation",
    moves: ["e4", "e6", "d4", "d5", "e5"],
  },
  {
    eco: "C01",
    name: "French Defense, Exchange Variation",
    moves: ["e4", "e6", "d4", "d5", "exd5"],
  },
  {
    eco: "C15",
    name: "French Defense, Winawer Variation",
    moves: ["e4", "e6", "d4", "d5", "Nc3", "Bb4"],
  },
  {
    eco: "C03",
    name: "French Defense, Tarrasch Variation",
    moves: ["e4", "e6", "d4", "d5", "Nd2"],
  },
  {
    eco: "B07",
    name: "Pirc Defense",
    moves: ["e4", "d6", "d4", "Nf6", "Nc3", "g6"],
  },
  { eco: "B06", name: "Modern Defense", moves: ["e4", "g6"] },
  { eco: "B02", name: "Alekhine Defense", moves: ["e4", "Nf6"] },
  { eco: "B01", name: "Scandinavian Defense", moves: ["e4", "d5"] },
  {
    eco: "B01",
    name: "Scandinavian Defense, Main Line",
    moves: ["e4", "d5", "exd5", "Qxd5", "Nc3"],
  },
  // 1. d4
  { eco: "D06", name: "Queen's Gambit", moves: ["d4", "d5", "c4"] },
  {
    eco: "D30",
    name: "Queen's Gambit Declined",
    moves: ["d4", "d5", "c4", "e6"],
  },
  {
    eco: "D63",
    name: "Queen's Gambit Declined, Orthodox Defense",
    moves: [
      "d4",
      "d5",
      "c4",
      "e6",
      "Nc3",
      "Nf6",
      "Bg5",
      "Be7",
      "e3",
      "O-O",
      "Nf3",
      "Nbd7",
    ],
  },
  {
    eco: "D20",
    name: "Queen's Gambit Accepted",
    moves: ["d4", "d5", "c4", "dxc4"],
  },
  { eco: "D10", name: "Slav Defense", moves: ["d4", "d5", "c4", "c6"] },
  {
    eco: "D43",
    name: "Semi-Slav Defense",
    moves: ["d4", "d5", "c4", "e6", "Nc3", "c6"],
  },
  {
    eco: "D02",
    name: "London System",
    moves: ["d4", "d5", "Nf3", "Nf6", "Bf4"],
  },
  { eco: "A80", name: "Dutch Defense", moves: ["d4", "f5"] },
  {
    eco: "E60",
    name: "King's Indian Defense",
    moves: ["d4", "Nf6", "c4", "g6"],
  },
  {
    eco: "E70",
    name: "King's Indian Defense, Classical Variation",
    moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6"],
  },
  {
    eco: "E20",
    name: "Nimzo-Indian Defense",
    moves: ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4"],
  },
  {
    eco: "E12",
    name: "Queen's Indian Defense",
    moves: ["d4", "Nf6", "c4", "e6", "Nf3", "b6"],
  },
  {
    eco: "D80",
    name: "Grünfeld Defense",
    moves: ["d4", "Nf6", "c4", "g6", "Nc3", "d5"],
  },
  {
    eco: "A60",
    name: "Modern Benoni",
    moves: ["d4", "Nf6", "c4", "c5", "d5", "e6"],
  },
  {
    eco: "A57",
    name: "Benko Gambit",
    moves: ["d4", "Nf6", "c4", "c5", "d5", "b5"],
  },
  {
    eco: "E00",
    name: "Catalan Opening",
    moves: ["d4", "Nf6", "c4", "e6", "g3"],
  },
  { eco: "A45", name: "Trompowsky Attack", moves: ["d4", "Nf6", "Bg5"] },
  { eco: "A51", name: "Budapest Gambit", moves: ["d4", "Nf6", "c4", "e5"] },
  { eco: "A40", name: "Queen's Pawn Game", moves: ["d4"] },
  { eco: "A40", name: "Queen's Pawn Game, Horwitz Defense", moves: ["d4", "e6"] },
  // Flank openings
  { eco: "A10", name: "English Opening", moves: ["c4"] },
  { eco: "A30", name: "English Opening, Symmetrical Variation", moves: ["c4", "c5"] },
  { eco: "A09", name: "Réti Opening", moves: ["Nf3", "d5", "c4"] },
  { eco: "A07", name: "King's Indian Attack", moves: ["Nf3", "d5", "g3"] },
  { eco: "A04", name: "Réti Opening", moves: ["Nf3"] },
  { eco: "A02", name: "Bird Opening", moves: ["f4"] },
  { eco: "A01", name: "Nimzo-Larsen Attack", moves: ["b3"] },
] as const;

export function normalizeSanForBook(san: string): string {
  return san.replace(/[+#!?]+$/g, "");
}

/**
 * Finds the longest opening-book prefix that matches the supplied SAN moves.
 */
export function identifyOpening(
  moves: readonly string[],
): OpeningMatch | null {
  const normalized = moves.map(normalizeSanForBook);
  let best: OpeningBookEntry | null = null;

  for (const entry of OPENING_BOOK) {
    if (entry.moves.length > normalized.length) continue;
    if (best && entry.moves.length <= best.moves.length) continue;
    const matches = entry.moves.every(
      (move, index) => normalized[index] === move,
    );
    if (matches) best = entry;
  }

  if (!best) return null;
  return {
    eco: best.eco,
    name: best.name,
    matchedPlies: best.moves.length,
  };
}

/**
 * True when the move sequence is still inside some verified opening book
 * line (i.e. a legal prefix of a known opening). Useful for classifying
 * opening-book moves while a game is in the book.
 */
export function matchesOpeningBookPrefix(
  moves: readonly string[],
): boolean {
  const normalized = moves.map(normalizeSanForBook);
  return OPENING_BOOK.some(
    (entry) =>
      normalized.length <= entry.moves.length &&
      normalized.every((move, index) => entry.moves[index] === move),
  );
}

/** Number of plies of the game that match the longest named opening line. */
export function openingBookMatchedPlies(
  moves: readonly string[],
): number {
  return identifyOpening(moves)?.matchedPlies ?? 0;
}
