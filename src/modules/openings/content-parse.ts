import { Chess } from "chess.js";
import { z } from "zod";
import {
  OPENING_SOURCE_COMMIT,
  OPENING_SOURCE_LICENSE,
  OPENING_SOURCE_NAME,
  OPENING_SOURCE_URL,
  type CuratedOpening,
  type CuratedVariation,
  type MoveAnnotation,
  type ReferenceLine,
  type TrapContent,
  type TrapSide,
} from "./types";

const annotationSchema = z.object({
  ply: z.number().int().min(1),
  san: z.string().min(1),
  text: z.string().min(1),
});

const curatedVariationSchema = z.object({
  name: z.string().min(1),
  ecoCode: z.string().min(2).max(3).optional(),
  isMainLine: z.boolean().optional(),
  moves: z.string().min(1),
  description: z.string().optional(),
  annotations: z.array(annotationSchema).min(1),
});

const curatedOpeningSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().min(2),
  family: z.string().min(2),
  ecoCode: z.string().min(2).max(3),
  side: z.enum(["WHITE", "BLACK"]),
  difficulty: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]),
  style: z.enum([
    "CLASSICAL",
    "ROMANTIC",
    "POSITIONAL",
    "HYPERMODERN",
    "DYNAMIC",
    "SYSTEM",
    "SOLID",
    "GAMBIT",
  ]),
  popularity: z.number().int().min(0).max(100),
  recommendedSkill: z.string().min(2),
  description: z.string().min(20),
  history: z.string().optional(),
  strategicPlans: z.array(z.string().min(3)).min(1),
  pawnStructures: z.array(z.string().min(3)).min(1),
  tacticalMotifs: z.array(z.string().min(3)).min(1),
  strengths: z.array(z.string().min(3)).min(1),
  weaknesses: z.array(z.string().min(3)).min(1),
  commonMistakes: z.array(z.string().min(3)).min(1),
  lichessPrefixes: z.array(z.string().min(1)).min(1),
  variations: z.array(curatedVariationSchema).min(1),
  references: z.array(z.string().url()).min(1),
});

const trapSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(3),
  openingSlug: z.string().nullable(),
  openingLabel: z.string().min(2),
  ecoCode: z.string().min(2).max(3).optional(),
  side: z.enum(["WHITE", "BLACK"]),
  difficulty: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]),
  description: z.string().min(20),
  moves: z.array(z.string().min(2)).min(4),
  criticalMistakePly: z.number().int().min(1),
  criticalMistakeText: z.string().min(20),
  punishmentText: z.string().min(20),
  explanation: z.string().min(40),
  defenseMoves: z.array(z.string().min(2)).min(4),
  defensiveContinuation: z.string().min(20),
  moveExplanations: z.array(annotationSchema).min(1),
  sourceName: z.string().min(2),
  sourceUrl: z.string().url(),
  sourceLicense: z.string().min(2),
  sourceNotes: z.string().min(2),
});

export class ContentValidationError extends Error {
  readonly issues: string[];

  constructor(context: string, issues: string[]) {
    super(`${context}: ${issues.join("; ")}`);
    this.name = "ContentValidationError";
    this.issues = issues;
  }
}

export function normalizeSanToken(token: string): string {
  return token.replace(/[!?]+$/g, "");
}

/**
 * Parses PGN movetext (without relying on headers) into canonical SAN moves.
 * Returns the moves and FEN after each move. Throws on illegal or malformed
 * input so imported content cannot silently drift.
 */
export function parsePgnMoves(pgn: string): { san: string[]; fens: string[] } {
  const cleaned = pgn
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\$\d+/g, " ")
    .replace(/\r?\n/g, " ");
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const chess = new Chess();
  const san: string[] = [];
  const fens: string[] = [];
  for (const token of tokens) {
    if (/^\d+\.(?:\.\.)?$/.test(token)) continue;
    if (token === "1-0" || token === "0-1" || token === "1/2-1/2" || token === "*") {
      continue;
    }
    const moveToken = normalizeSanToken(token);
    if (!moveToken) continue;
    let move;
    try {
      move = chess.move(moveToken);
    } catch {
      throw new Error(`Illegal or unreadable SAN move "${token}" in PGN.`);
    }
    san.push(move.san);
    fens.push(chess.fen());
  }
  return { san, fens };
}

export function replaySanLine(moves: readonly string[], startFen?: string): string[] {
  const chess = startFen ? new Chess(startFen) : new Chess();
  const fens: string[] = [chess.fen()];
  for (const [index, san] of moves.entries()) {
    let move;
    try {
      move = chess.move(san);
    } catch (error) {
      throw new Error(
        `Illegal move at ply ${index + 1} ("${san}"): ${
          error instanceof Error ? error.message : "illegal move"
        }`,
      );
    }
    fens.push(move.after);
  }
  return fens;
}

export function finalFenForMoves(
  moves: readonly string[],
  startFen?: string,
): string {
  const fens = replaySanLine(moves, startFen);
  return fens[fens.length - 1];
}


/**
 * Parses user-supplied SAN or PGN movetext from an arbitrary starting FEN.
 * Headers, comments, variations, move numbers, and results are ignored.
 */
export function parseUserMoveInput(input: string, startFen?: string): string[] {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Enter at least one move in SAN or PGN format.");
  }
  const withoutHeaders = trimmed.replace(/^\[[^\]]*\]\s*$/gm, " ");
  const cleaned = withoutHeaders
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\$\d+/g, " ");
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const chess = startFen ? new Chess(startFen) : new Chess();
  const moves: string[] = [];
  for (const token of tokens) {
    if (/^\d+\.(?:\.\.)?$/.test(token)) continue;
    if (token === "1-0" || token === "0-1" || token === "1/2-1/2" || token === "*") {
      continue;
    }
    const moveToken = normalizeSanToken(token);
    if (!moveToken) continue;
    let move;
    try {
      move = chess.move(moveToken);
    } catch {
      throw new Error(
        `Could not play "${token}" at move ${moves.length + 1} from the starting position.`,
      );
    }
    moves.push(move.san);
  }
  if (moves.length === 0) {
    throw new Error("No moves were found in the input.");
  }
  return moves;
}

export function splitSanLine(moves: string): string[] {
  return moves.trim().split(/\s+/).filter(Boolean);
}

export function normalizeFamilyName(name: string): string {
  const beforeColon = name.split(":")[0] ?? name;
  const beforeComma = beforeColon.split(",")[0] ?? beforeColon;
  return beforeComma.trim();
}

export function inferSideFromName(name: string): TrapSide {
  if (/(Defen[cs]e|Indian|Benko|Latvian|Elephant|Englund)/i.test(name)) {
    return "BLACK";
  }
  return "WHITE";
}

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
}

export function lineSlugHash(moves: readonly string[]): string {
  let hash = 2166136261;
  for (const char of moves.join(" ")) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function validateMoveAnnotations(
  context: string,
  moves: readonly string[],
  annotations: readonly MoveAnnotation[],
  options: { requireAllPlies?: boolean } = {},
): string[] {
  const issues: string[] = [];
  const seen = new Set<number>();
  for (const annotation of annotations) {
    if (seen.has(annotation.ply)) {
      issues.push(`${context}: duplicate annotation for ply ${annotation.ply}`);
    }
    seen.add(annotation.ply);
    if (annotation.ply < 1 || annotation.ply > moves.length) {
      issues.push(
        `${context}: annotation ply ${annotation.ply} is outside the ${moves.length}-ply line`,
      );
      continue;
    }
    if (moves[annotation.ply - 1] !== annotation.san) {
      issues.push(
        `${context}: annotation ply ${annotation.ply} says "${annotation.san}" but the move is "${moves[annotation.ply - 1]}"`,
      );
    }
    if (!annotation.text.trim()) {
      issues.push(`${context}: annotation for ply ${annotation.ply} is empty`);
    }
  }
  if (options.requireAllPlies) {
    for (let ply = 1; ply <= moves.length; ply += 1) {
      if (!seen.has(ply)) {
        issues.push(`${context}: missing annotation for ply ${ply}`);
      }
    }
  }
  return issues;
}

export function parseCuratedOpenings(raw: unknown): CuratedOpening[] {
  const parsed = z.array(curatedOpeningSchema).safeParse(raw);
  if (!parsed.success) {
    throw new ContentValidationError(
      "Curated openings",
      parsed.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ),
    );
  }
  const issues: string[] = [];
  const slugs = new Set<string>();
  for (const opening of parsed.data) {
    if (slugs.has(opening.slug)) {
      issues.push(`Duplicate opening slug "${opening.slug}"`);
    }
    slugs.add(opening.slug);
    const variationNames = new Set<string>();
    let hasMainLine = false;
    for (const variation of opening.variations) {
      const context = `${opening.slug} / ${variation.name}`;
      if (variationNames.has(variation.name)) {
        issues.push(`${context}: duplicate variation name`);
      }
      variationNames.add(variation.name);
      if (variation.isMainLine) hasMainLine = true;
      const moves = splitSanLine(variation.moves);
      try {
        replaySanLine(moves);
      } catch (error) {
        issues.push(
          `${context}: ${error instanceof Error ? error.message : "illegal line"}`,
        );
        continue;
      }
      issues.push(
        ...validateMoveAnnotations(context, moves, variation.annotations, {
          requireAllPlies: Boolean(variation.isMainLine),
        }),
      );
    }
    if (!hasMainLine) {
      issues.push(`${opening.slug}: no variation is marked as the main line`);
    }
  }
  if (issues.length > 0) {
    throw new ContentValidationError("Curated openings", issues);
  }
  return parsed.data as CuratedOpening[];
}

export function parseTraps(raw: unknown): TrapContent[] {
  const parsed = z.array(trapSchema).safeParse(raw);
  if (!parsed.success) {
    throw new ContentValidationError(
      "Opening traps",
      parsed.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ),
    );
  }
  const issues: string[] = [];
  const slugs = new Set<string>();
  for (const trap of parsed.data as TrapContent[]) {
    if (slugs.has(trap.slug)) issues.push(`Duplicate trap slug "${trap.slug}"`);
    slugs.add(trap.slug);
    try {
      const fens = replaySanLine(trap.moves);
      if (trap.criticalMistakePly >= trap.moves.length) {
        issues.push(`${trap.slug}: critical mistake is the final ply`);
      }
      const trapSideMoveParity = trap.side === "WHITE" ? 1 : 0;
      const victimMoveParity = trapSideMoveParity === 1 ? 0 : 1;
      if (trap.criticalMistakePly % 2 !== victimMoveParity) {
        issues.push(
          `${trap.slug}: critical mistake ply ${trap.criticalMistakePly} is not a move by the victim side (${trap.side === "WHITE" ? "Black" : "White"})`,
        );
      }
      // At least one trap-side move must follow the victim's mistake.
      if (trap.moves.length <= trap.criticalMistakePly) {
        issues.push(`${trap.slug}: no punishment move follows the mistake`);
      }
      issues.push(
        ...validateMoveAnnotations(trap.slug, trap.moves, trap.moveExplanations, {
          requireAllPlies: true,
        }),
      );
      const defenseFens = replaySanLine(trap.defenseMoves);
      if (defenseFens.length <= 1) {
        issues.push(`${trap.slug}: defense line is empty`);
      }
      for (let ply = 1; ply < trap.criticalMistakePly; ply += 1) {
        if (trap.moves[ply - 1] !== trap.defenseMoves[ply - 1]) {
          issues.push(
            `${trap.slug}: defense diverges before the critical mistake at ply ${ply}`,
          );
          break;
        }
      }
      if (
        trap.defenseMoves[trap.criticalMistakePly - 1] ===
        trap.moves[trap.criticalMistakePly - 1]
      ) {
        issues.push(
          `${trap.slug}: defense plays the same mistake move at ply ${trap.criticalMistakePly}`,
        );
      }
      const finalFen = fens[fens.length - 1];
      if (!finalFen) issues.push(`${trap.slug}: could not compute final FEN`);
    } catch (error) {
      issues.push(
        `${trap.slug}: ${error instanceof Error ? error.message : "illegal line"}`,
      );
    }
  }
  if (issues.length > 0) {
    throw new ContentValidationError("Opening traps", issues);
  }
  return parsed.data as TrapContent[];
}

export function parseLichessTsv(tsv: string): ReferenceLine[] {
  const lines = tsv.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];
  const header = lines[0].split("\t").map((column) => column.trim());
  const ecoIndex = header.indexOf("eco");
  const nameIndex = header.indexOf("name");
  const pgnIndex = header.indexOf("pgn");
  if (ecoIndex < 0 || nameIndex < 0 || pgnIndex < 0) {
    throw new Error("Lichess TSV must include eco, name, and pgn columns.");
  }

  interface ParsedEntry {
    eco: string;
    name: string;
    family: string;
    side: TrapSide;
    pgn: string;
    moves: string[];
    fens: string[];
  }

  const parsedEntries: ParsedEntry[] = [];
  const skipped: string[] = [];
  for (const line of lines.slice(1)) {
    const columns = line.split("\t");
    const eco = (columns[ecoIndex] ?? "").trim();
    const name = (columns[nameIndex] ?? "").trim();
    const pgn = (columns[pgnIndex] ?? "").trim();
    if (!eco || !name || !pgn) continue;
    try {
      const { san, fens } = parsePgnMoves(pgn);
      if (san.length === 0) continue;
      parsedEntries.push({
        eco,
        name,
        family: normalizeFamilyName(name),
        side: inferSideFromName(name),
        pgn,
        moves: san,
        fens,
      });
    } catch {
      skipped.push(`${eco} ${name}`);
    }
  }
  if (skipped.length > 0) {
    throw new ContentValidationError(
      "Lichess opening data",
      skipped.map((entry) => `Could not parse legal PGN: ${entry}`),
    );
  }

  // Map every move prefix to the shortest line that reaches it, giving each
  // position its named opening (Lichess's own matching convention).
  const prefixMap = new Map<string, { name: string; eco: string }>();
  for (const entry of parsedEntries) {
    for (let length = 1; length <= entry.moves.length; length += 1) {
      const key = entry.moves.slice(0, length).join(" ");
      const existing = prefixMap.get(key);
      if (!existing || entry.moves.length < existingNameLength(existing)) {
        prefixMap.set(key, { name: entry.name, eco: entry.eco });
      }
    }
  }
  function existingNameLength(existing: { name: string; eco: string }) {
    return existing.name.length;
  }

  const retrievedAt = new Date().toISOString().slice(0, 10);
  return parsedEntries.map((entry) => {
    const moveExplanations: MoveAnnotation[] = entry.moves.map((san, index) => {
      const key = entry.moves.slice(0, index + 1).join(" ");
      const positionName = prefixMap.get(key) ?? {
        name: entry.name,
        eco: entry.eco,
      };
      const isFinal = index === entry.moves.length - 1;
      return {
        ply: index + 1,
        san,
        text: isFinal
          ? `Reaches ${positionName.name} (${positionName.eco}).`
          : `After ${san}, the position is recognised as ${positionName.name} (${positionName.eco}).`,
      };
    });
    return {
      eco: entry.eco,
      name: entry.name,
      family: entry.family,
      side: entry.side,
      moves: entry.moves,
      pgn: entry.pgn,
      finalFen: entry.fens[entry.fens.length - 1] ?? new Chess().fen(),
      moveExplanations,
      sourceName: OPENING_SOURCE_NAME,
      sourceUrl: `${OPENING_SOURCE_URL}/blob/${OPENING_SOURCE_COMMIT}`,
      sourceLicense: OPENING_SOURCE_LICENSE,
      sourceNotes: `Imported from Lichess chess-openings commit ${OPENING_SOURCE_COMMIT} on ${retrievedAt}. Data is CC0.`,
    } satisfies ReferenceLine;
  });
}

export function findCuratedOpeningForLine(
  lineName: string,
  curated: readonly Pick<CuratedOpening, "slug" | "lichessPrefixes">[],
): CuratedOpening["slug"] | null {
  let best: { slug: string; length: number } | null = null;
  for (const opening of curated) {
    for (const prefix of opening.lichessPrefixes) {
      const matches =
        lineName === prefix ||
        lineName.startsWith(`${prefix}:`) ||
        lineName.startsWith(`${prefix},`);
      if (matches && (!best || prefix.length > best.length)) {
        best = { slug: opening.slug, length: prefix.length };
      }
    }
  }
  return best?.slug ?? null;
}

export function variationSortKey(variation: CuratedVariation, index: number): number {
  return (variation.isMainLine ? -100 : 0) + index;
}
