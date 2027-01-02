/**
 * Chess notation pronunciation for the Voice Coach.
 *
 * Text-to-speech engines read raw SAN move tokens poorly ("Nf3" becomes "en
 * eff three"). These helpers turn moves into natural instructor phrasing
 * while leaving ordinary prose alone.
 */

const PIECE_NAMES: Record<string, string> = {
  K: "King",
  Q: "Queen",
  R: "Rook",
  B: "Bishop",
  N: "Knight",
  P: "Pawn",
};

const PROMOTION_NAMES: Record<string, string> = {
  Q: "Queen",
  R: "Rook",
  B: "Bishop",
  N: "Knight",
};

const CASTLE_KINGSIDE = /^(?:O-O|0-0)([+#]?)$/;
const CASTLE_QUEENSIDE = /^(?:O-O-O|0-0-0)([+#]?)$/;
const PIECE_MOVE =
  /^([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])(?:=([QRBN]))?([+#]?)$/;
const PAWN_CAPTURE =
  /^([a-h])x([a-h][1-8])(?:=([QRBN]))?([+#]?)$/;
const PAWN_MOVE = /^([a-h][1-8])(?:=([QRBN]))?([+#]?)$/;

const MOVE_TOKEN =
  /(?<![A-Za-z0-9])(?:O-O-O|0-0-0|O-O|0-0|[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)[+#]?[!?]*/g;

function squareLabel(square: string): string {
  return square.toUpperCase();
}

function suffixSpeech(suffix: string): string {
  if (suffix.includes("#")) return ", checkmate";
  if (suffix.includes("+")) return ", check";
  return "";
}

function promotionSpeech(promotion: string | undefined): string {
  if (!promotion) return "";
  return `, promotes to ${PROMOTION_NAMES[promotion] ?? "Queen"}`;
}

function cleanSanToken(raw: string): string {
  return raw.trim().replace(/[!?]+$/g, "");
}

/**
 * Converts a single SAN move into instructor-style spoken language.
 * Examples: Nf3 -> "Knight to F3", exd5 -> "E pawn takes D5",
 * O-O -> "Castle kingside", Qg7# -> "Queen to G7, checkmate".
 */
export function sanToSpeech(rawSan: string): string {
  const san = cleanSanToken(rawSan);
  if (!san) return "";

  const queenside = san.match(CASTLE_QUEENSIDE);
  if (queenside) {
    return `Castle queenside${suffixSpeech(queenside[1])}`;
  }
  const kingside = san.match(CASTLE_KINGSIDE);
  if (kingside) {
    return `Castle kingside${suffixSpeech(kingside[1])}`;
  }

  const piece = san.match(PIECE_MOVE);
  if (piece) {
    const [, symbol, , capture, square, promotion, suffix] = piece;
    const name = PIECE_NAMES[symbol] ?? "Piece";
    const base = `${name} ${capture ? "takes" : "to"} ${squareLabel(square)}`;
    return `${base}${promotionSpeech(promotion)}${suffixSpeech(suffix)}`;
  }

  const pawnCapture = san.match(PAWN_CAPTURE);
  if (pawnCapture) {
    const [, file, square, promotion, suffix] = pawnCapture;
    return `${file.toUpperCase()} pawn takes ${squareLabel(square)}${promotionSpeech(
      promotion,
    )}${suffixSpeech(suffix)}`;
  }

  const pawnMove = san.match(PAWN_MOVE);
  if (pawnMove) {
    const [, square, promotion, suffix] = pawnMove;
    return `Pawn to ${squareLabel(square)}${promotionSpeech(promotion)}${suffixSpeech(
      suffix,
    )}`;
  }

  return san;
}

function precedingWords(text: string, index: number, length = 24): string {
  return text.slice(Math.max(0, index - length), index).trimEnd();
}

function followingNonSpace(text: string, endIndex: number): string {
  return text.slice(endIndex).match(/^\s*([^\s])/)?.[1] ?? "";
}

const SQUARE_PREFIX =
  /\b(?:on|at|from|to|square|squares|file|rank|diagonal|covering|covers|controls?|aims?\s+at|targets?|attack(?:s|ed|ing)?|occup(?:y|ies)|lands?\s+on|stands?\s+on|sits?\s+on|toward|towards|around)\s*$/i;

const MOVE_PREFIX =
  /\b(?:play|plays|played|playing|move|moves|moved|choose|try|find|follow(?:ed)?(?:\s+by)?|then|with|next|of|the\s+move|calculate|consider|was|were|is|are|reply|replies|replied)\s*$/i;

function isBareSquareMove(
  text: string,
  token: string,
  startIndex: number,
  endIndex: number,
  previousWasMove: boolean,
  previousEnd: number,
): boolean {
  // A bare square (e.g. "c4") is only a pawn move when context signals move
  // notation. In prose such as "the bishop on c4" it is a board square.
  if (/[+#]/.test(token)) return true;
  const before = precedingWords(text, startIndex);
  if (/\d+\.{1,3}$/.test(before)) return true;
  if (MOVE_PREFIX.test(before)) return true;
  if (SQUARE_PREFIX.test(before)) return false;
  if (previousWasMove) {
    const gap = text.slice(previousEnd, startIndex);
    if (/^\s*(?:\d+\.{1,3}\s*)?$/.test(gap)) return true;
    if (/^\s*(?:[,;]|\band\b)\s*$/.test(gap)) return true;
  }
  const after = followingNonSpace(text, endIndex);
  if (/[a-h][1-8]/.test(after) && previousWasMove) return true;
  return false;
}

function isStrongMoveSan(san: string): boolean {
  if (CASTLE_KINGSIDE.test(san) || CASTLE_QUEENSIDE.test(san)) return true;
  if (PIECE_MOVE.test(san) || PAWN_CAPTURE.test(san)) return true;
  if (/[+#=]/.test(san)) return true;
  return false;
}

function isBareSquareSan(san: string): boolean {
  return PAWN_MOVE.test(san) && !isStrongMoveSan(san);
}

interface ClassifiedToken {
  token: string;
  san: string;
  start: number;
  end: number;
  isMove: boolean;
}

const MOVE_CHAIN_GAP = /^\s*(?:\d+\.{1,3}\s*)?$/;

/**
 * Classifies every SAN-like token in prose as a chess move or as a plain
 * board square. Bare squares only become pawn moves when the context signals
 * move notation or when they belong to a move sequence containing an
 * unambiguous move (piece move, capture, castle, check, or promotion).
 */
function classifyTokens(text: string): ClassifiedToken[] {
  const tokens: ClassifiedToken[] = [];
  MOVE_TOKEN.lastIndex = 0;
  let match: RegExpExecArray | null;
  let previousWasMove = false;
  let previousEnd = 0;
  while ((match = MOVE_TOKEN.exec(text)) !== null) {
    const token = match[0];
    const start = match.index;
    const end = start + token.length;
    const san = cleanSanToken(token);
    const strong = isStrongMoveSan(san);
    const bare = isBareSquareSan(san);
    const isMove: boolean = strong
      ? true
      : bare
        ? isBareSquareMove(
            text,
            san,
            start,
            end,
            previousWasMove,
            previousEnd,
          )
        : false;
    tokens.push({ token, san, start, end, isMove });
    previousWasMove = isMove;
    previousEnd = end;
  }

  // Propagate move status across SAN chains that contain a definite move, so
  // sequences like "Variation: e4 e5 Nf3" speak pawn moves correctly.
  let changed = true;
  let guard = 0;
  while (changed && guard < tokens.length + 1) {
    changed = false;
    guard += 1;
    for (let index = 0; index < tokens.length; index += 1) {
      const current = tokens[index];
      if (current.isMove || !isBareSquareSan(current.san)) continue;
      const previous = index > 0 ? tokens[index - 1] : null;
      const next = index < tokens.length - 1 ? tokens[index + 1] : null;
      const linkedToPrevious =
        previous !== null &&
        previous.isMove &&
        MOVE_CHAIN_GAP.test(text.slice(previous.end, current.start));
      const linkedToNext =
        next !== null &&
        next.isMove &&
        MOVE_CHAIN_GAP.test(text.slice(current.end, next.start));
      if (linkedToPrevious || linkedToNext) {
        current.isMove = true;
        changed = true;
      }
    }
  }
  return tokens;
}

/**
 * Converts SAN moves and chess squares inside prose into speakable text.
 * Piece moves/captures/castling are always expanded; bare pawn moves are only
 * expanded when the surrounding words indicate move notation, so squares in
 * phrases like "the bishop on c4" become "C4" instead of "Pawn to C4".
 */
export function textToSpeechText(text: string): string {
  if (!text) return "";
  const tokens = classifyTokens(text);
  if (tokens.length === 0) return text.replace(/\s+/g, " ").trim();
  let result = "";
  let cursor = 0;
  for (const item of tokens) {
    result += text.slice(cursor, item.start);
    if (item.isMove) {
      result += sanToSpeech(item.san);
    } else if (isBareSquareSan(item.san)) {
      result += squareLabel(item.san.slice(0, 2));
    } else {
      result += item.token;
    }
    cursor = item.end;
  }
  result += text.slice(cursor);
  return result.replace(/\s+/g, " ").trim();
}

/**
 * Removes move tokens from text so Practice-mode guidance never accidentally
 * announces the expected answer.
 */
export function stripSanFromText(text: string): string {
  if (!text) return "";
  const tokens = classifyTokens(text);
  if (tokens.length === 0) {
    return text
      .replace(/\b\d+\.{1,3}(?=\s|$)/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  let result = "";
  let cursor = 0;
  for (const item of tokens) {
    result += text.slice(cursor, item.start);
    result += item.isMove ? " " : item.token;
    cursor = item.end;
  }
  result += text.slice(cursor);
  return result
    .replace(/\b\d+\.{1,3}(?=\s|$)/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,;:.-]+|[\s,;:]+$/g, "")
    .trim();
}

/** Strips common Markdown/formatting so AI explanations read naturally aloud. */
export function plainTextForSpeech(text: string): string {
  if (!text) return "";
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Keeps narration concise by trimming to whole sentences where possible.
 */
export function truncateForSpeech(text: string, maxChars = 800): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean || clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars);
  const sentenceEnd = Math.max(
    sliced.lastIndexOf(". "),
    sliced.lastIndexOf("! "),
    sliced.lastIndexOf("? "),
  );
  if (sentenceEnd >= Math.floor(maxChars * 0.55)) {
    return sliced.slice(0, sentenceEnd + 1).trim();
  }
  const wordEnd = sliced.lastIndexOf(" ");
  return `${sliced.slice(0, wordEnd > 0 ? wordEnd : maxChars).trimEnd()}…`;
}
