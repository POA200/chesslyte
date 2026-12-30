import { STARTING_FEN } from "@/modules/chess/game";
import { Chess } from "chess.js";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import {
  findCuratedOpeningForLine,
  normalizeFamilyName,
  replaySanLine,
  slugify,
  splitSanLine,
} from "@/modules/openings/content-parse";
import {
  OPENING_SOURCE_COMMIT,
  OPENING_SOURCE_LICENSE,
  OPENING_SOURCE_NAME,
  OPENING_SOURCE_URL,
  type CuratedOpening,
  type ReferenceLine,
  type TrapContent,
} from "@/modules/openings/types";
import { parseAcademyLessonContent } from "@/modules/academy/content-parse";
import { difficultyFromLevel, type AcademyLessonContent } from "@/modules/academy/types";
import type {
  CheckmatePatternDefinition,
} from "@/modules/checkmate-patterns/types";
import type {
  ChessStyleDefinition,
  StyleAssessmentExercise,
} from "@/modules/chess-styles/types";
import type { LoadedContent } from "./load-content";

function jsonAnnotations(
  annotations: readonly { ply: number; san: string; text: string }[],
): Prisma.InputJsonValue {
  return annotations.map((annotation) => ({
    ply: annotation.ply,
    san: annotation.san,
    text: annotation.text,
  })) as unknown as Prisma.InputJsonValue;
}

export interface ImportStats {
  curatedOpenings: number;
  referenceOpenings: number;
  curatedVariations: number;
  referenceVariations: number;
  traps: number;
  middlegameLessons: number;
  endgameLessons: number;
  checkmatePatterns: number;
  chessStyles: number;
  styleAssessmentExercises: number;
}

function resultForFinalFen(fen: string): string {
  const chess = new Chess(fen, { skipValidation: true });
  if (!chess.isGameOver()) return "*";
  if (chess.isCheckmate()) {
    return chess.turn() === "w" ? "0-1" : "1-0";
  }
  return "1/2-1/2";
}

function buildTrapPgn(trap: TrapContent): string {
  const chess = new Chess();
  chess.setHeader("Event", "Chesslyte Opening Trap");
  chess.setHeader("Site", "Chesslyte");
  chess.setHeader("Date", "????.??.??");
  chess.setHeader("Round", "-");
  chess.setHeader("White", trap.side === "WHITE" ? "Trap setter" : "Victim");
  chess.setHeader("Black", trap.side === "WHITE" ? "Victim" : "Trap setter");
  const fens = replaySanLine(trap.moves, STARTING_FEN);
  chess.setHeader("Result", resultForFinalFen(fens[fens.length - 1]));
  for (const san of trap.moves) {
    chess.move(san);
  }
  return chess.pgn({ maxWidth: 80, newline: "\n" });
}

function curatedVariationSlug(name: string): string {
  return `curated-${slugify(name)}`;
}

function referenceVariationSlug(line: Pick<ReferenceLine, "name" | "moves">): string {
  return `ref-${slugify(line.name)}-${lineSlugHashLocal(line.moves)}`;
}

function lineSlugHashLocal(moves: readonly string[]): string {
  let hash = 2166136261;
  for (const char of moves.join(" ")) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function curatedOpeningSource(opening: CuratedOpening) {
  return {
    sourceName: "Chesslyte editorial content",
    sourceUrl: opening.references[0] ?? null,
    sourceLicense: "CC BY-SA 4.0 (references); CC0 1.0 (Lichess data)",
    sourceNotes: `Editorial content written for Chesslyte and cross-checked against: ${opening.references.join(", ")}. Lichess reference lines imported from commit ${OPENING_SOURCE_COMMIT}.`,
  };
}

async function upsertCuratedOpenings(
  prisma: PrismaClient,
  curated: readonly CuratedOpening[],
  stats: ImportStats,
): Promise<Map<string, string>> {
  const openingIds = new Map<string, string>();
  for (const [index, opening] of curated.entries()) {
    const source = curatedOpeningSource(opening);
    const retrievedAt = new Date();
    const upserted = await prisma.opening.upsert({
      where: { slug: opening.slug },
      create: {
        slug: opening.slug,
        name: opening.name,
        family: opening.family,
        ecoCode: opening.ecoCode,
        side: opening.side,
        style: opening.style,
        popularity: opening.popularity,
        recommendedSkill: opening.recommendedSkill,
        description: opening.description,
        history: opening.history ?? null,
        strategicPlans: opening.strategicPlans,
        pawnStructures: opening.pawnStructures,
        tacticalMotifs: opening.tacticalMotifs,
        strengths: opening.strengths,
        weaknesses: opening.weaknesses,
        commonMistakes: opening.commonMistakes,
        mainLineMoves: opening.variations.find((v) => v.isMainLine)?.moves ?? opening.variations[0]?.moves ?? null,
        difficulty: opening.difficulty,
        isCurated: true,
        isPublished: true,
        sortOrder: index + 1,
        ...source,
        sourceRetrievedAt: retrievedAt,
      },
      update: {
        name: opening.name,
        family: opening.family,
        ecoCode: opening.ecoCode,
        side: opening.side,
        style: opening.style,
        popularity: opening.popularity,
        recommendedSkill: opening.recommendedSkill,
        description: opening.description,
        history: opening.history ?? null,
        strategicPlans: opening.strategicPlans,
        pawnStructures: opening.pawnStructures,
        tacticalMotifs: opening.tacticalMotifs,
        strengths: opening.strengths,
        weaknesses: opening.weaknesses,
        commonMistakes: opening.commonMistakes,
        mainLineMoves: opening.variations.find((v) => v.isMainLine)?.moves ?? opening.variations[0]?.moves ?? null,
        difficulty: opening.difficulty,
        isCurated: true,
        isPublished: true,
        sortOrder: index + 1,
        ...source,
        sourceRetrievedAt: retrievedAt,
      },
      select: { id: true },
    });
    openingIds.set(opening.slug, upserted.id);
    stats.curatedOpenings += 1;

    const variationSlugs: string[] = [];
    for (const [variationIndex, variation] of opening.variations.entries()) {
      const moves = splitSanLine(variation.moves);
      const fens = replaySanLine(moves);
      const slug = curatedVariationSlug(variation.name);
      variationSlugs.push(slug);
      await prisma.openingVariation.upsert({
        where: {
          openingId_slug: { openingId: upserted.id, slug },
        },
        create: {
          openingId: upserted.id,
          slug,
          name: variation.name,
          ecoCode: variation.ecoCode ?? opening.ecoCode,
          moves: moves.join(" "),
          fen: fens[fens.length - 1],
          description: variation.description ?? null,
          moveExplanations: jsonAnnotations(variation.annotations),
          isMainLine: Boolean(variation.isMainLine),
          isCurated: true,
          sortOrder: variation.isMainLine ? 0 : variationIndex + 1,
          sourceName: "Chesslyte editorial content",
          sourceUrl: opening.references[0] ?? null,
          sourceLicense: "CC BY-SA 4.0 (references); CC0 1.0 (Lichess data)",
          sourceNotes: `Curated line for ${opening.name}. Cross-checked with ${opening.references.join(", ")}.`,
          sourceRetrievedAt: retrievedAt,
        },
        update: {
          name: variation.name,
          ecoCode: variation.ecoCode ?? opening.ecoCode,
          moves: moves.join(" "),
          fen: fens[fens.length - 1],
          description: variation.description ?? null,
          moveExplanations: jsonAnnotations(variation.annotations),
          isMainLine: Boolean(variation.isMainLine),
          isCurated: true,
          sortOrder: variation.isMainLine ? 0 : variationIndex + 1,
          sourceName: "Chesslyte editorial content",
          sourceUrl: opening.references[0] ?? null,
          sourceLicense: "CC BY-SA 4.0 (references); CC0 1.0 (Lichess data)",
          sourceNotes: `Curated line for ${opening.name}. Cross-checked with ${opening.references.join(", ")}.`,
          sourceRetrievedAt: retrievedAt,
        },
      });
      stats.curatedVariations += 1;
    }

    await prisma.openingVariation.deleteMany({
      where: {
        openingId: upserted.id,
        isCurated: true,
        slug: { notIn: variationSlugs },
      },
    });
  }
  return openingIds;
}

async function upsertReferenceOpenings(
  prisma: PrismaClient,
  curated: readonly CuratedOpening[],
  curatedOpeningIds: Map<string, string>,
  referenceLines: readonly ReferenceLine[],
  stats: ImportStats,
): Promise<Map<string, string>> {
  const openingIds = new Map<string, string>(curatedOpeningIds);
  const unmatchedByFamily = new Map<string, ReferenceLine[]>();
  for (const line of referenceLines) {
    const curatedSlug = findCuratedOpeningForLine(line.name, curated);
    if (curatedSlug) continue;
    const family = normalizeFamilyName(line.family);
    const list = unmatchedByFamily.get(family);
    if (list) list.push(line);
    else unmatchedByFamily.set(family, [line]);
  }

  const retrievedAt = new Date();
  const sortedFamilies = [...unmatchedByFamily.entries()].sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    return a[0].localeCompare(b[0]);
  });

  let sortOrder = 1000;
  for (const [family, lines] of sortedFamilies) {
    const slug = `ref-${slugify(family)}`;
    const representative = [...lines].sort(
      (a, b) => a.moves.length - b.moves.length || a.name.localeCompare(b.name),
    )[0];
    const ecos = [...new Set(lines.map((line) => line.eco))].sort();
    const ecoCode = representative.eco;
    const side = representative.side;
    const description = `Reference opening family imported from the Lichess opening database: ${lines.length} verified named ${lines.length === 1 ? "line" : "lines"} across ECO ${ecos.slice(0, 6).join(", ")}${ecos.length > 6 ? " and more" : ""}. Use the variation explorer below to step through every line with an interactive board; editorial study notes have been curated for the required opening families marked as Chesslyte guides.`;
    const source = {
      sourceName: OPENING_SOURCE_NAME,
      sourceUrl: `${OPENING_SOURCE_URL}/blob/${OPENING_SOURCE_COMMIT}`,
      sourceLicense: OPENING_SOURCE_LICENSE,
      sourceNotes: `Imported from Lichess chess-openings commit ${OPENING_SOURCE_COMMIT}. Family grouping and move labels are derived directly from the dataset.`,
    };
    const upserted = await prisma.opening.upsert({
      where: { slug },
      create: {
        slug,
        name: family,
        family,
        ecoCode,
        side,
        difficulty: null,
        style: null,
        popularity: null,
        recommendedSkill: null,
        description,
        history: null,
        strategicPlans: [],
        pawnStructures: [],
        tacticalMotifs: [],
        strengths: [],
        weaknesses: [],
        commonMistakes: [],
        mainLineMoves: representative.moves.join(" "),
        isCurated: false,
        isPublished: true,
        sortOrder,
        ...source,
        sourceRetrievedAt: retrievedAt,
      },
      update: {
        name: family,
        family,
        ecoCode,
        side,
        difficulty: null,
        style: null,
        popularity: null,
        recommendedSkill: null,
        description,
        mainLineMoves: representative.moves.join(" "),
        isCurated: false,
        isPublished: true,
        sortOrder,
        ...source,
        sourceRetrievedAt: retrievedAt,
      },
      select: { id: true },
    });
    openingIds.set(slug, upserted.id);
    stats.referenceOpenings += 1;
    sortOrder += 1;
  }

  // Group every Lichess line under its curated or reference opening.
  const linesByOpening = new Map<string, ReferenceLine[]>();
  for (const line of referenceLines) {
    const curatedSlug = findCuratedOpeningForLine(line.name, curated);
    const targetSlug = curatedSlug ?? `ref-${slugify(normalizeFamilyName(line.family))}`;
    const openingId = openingIds.get(targetSlug);
    if (!openingId) continue;
    const list = linesByOpening.get(openingId);
    if (list) list.push(line);
    else linesByOpening.set(openingId, [line]);
  }

  for (const [openingId, lines] of linesByOpening.entries()) {
    const slugs: string[] = [];
    const sorted = [...lines].sort(
      (a, b) => a.moves.length - b.moves.length || a.name.localeCompare(b.name),
    );
    for (const [index, line] of sorted.entries()) {
      const slug = referenceVariationSlug(line);
      slugs.push(slug);
      const fens = replaySanLine(line.moves);
      await prisma.openingVariation.upsert({
        where: { openingId_slug: { openingId, slug } },
        create: {
          openingId,
          slug,
          name: line.name,
          ecoCode: line.eco,
          moves: line.moves.join(" "),
          fen: fens[fens.length - 1],
          description: `Lichess reference line: ${line.name} (${line.eco}).`,
          moveExplanations: jsonAnnotations(line.moveExplanations),
          isMainLine: false,
          isCurated: false,
          sourceName: line.sourceName,
          sourceUrl: line.sourceUrl,
          sourceLicense: line.sourceLicense,
          sourceNotes: line.sourceNotes,
          sourceRetrievedAt: retrievedAt,
          sortOrder: index + 1,
        },
        update: {
          name: line.name,
          ecoCode: line.eco,
          moves: line.moves.join(" "),
          fen: fens[fens.length - 1],
          description: `Lichess reference line: ${line.name} (${line.eco}).`,
          moveExplanations: jsonAnnotations(line.moveExplanations),
          isCurated: false,
          sourceName: line.sourceName,
          sourceUrl: line.sourceUrl,
          sourceLicense: line.sourceLicense,
          sourceNotes: line.sourceNotes,
          sourceRetrievedAt: retrievedAt,
          sortOrder: index + 1,
        },
      });
      stats.referenceVariations += 1;
    }
    await prisma.openingVariation.deleteMany({
      where: {
        openingId,
        isCurated: false,
        slug: { notIn: slugs },
      },
    });
  }

  return openingIds;
}

async function upsertTraps(
  prisma: PrismaClient,
  traps: readonly TrapContent[],
  curatedOpeningIds: Map<string, string>,
  stats: ImportStats,
): Promise<void> {
  const retrievedAt = new Date();
  for (const trap of traps) {
    const fens = replaySanLine(trap.moves, STARTING_FEN);
    const openingId = trap.openingSlug
      ? curatedOpeningIds.get(trap.openingSlug) ?? null
      : null;
    if (trap.openingSlug && !openingId) {
      throw new Error(
        `Trap "${trap.slug}" references unknown opening "${trap.openingSlug}".`,
      );
    }
    const data = {
      title: trap.title,
      description: trap.description,
      openingId,
      openingLabel: trap.openingLabel,
      ecoCode: trap.ecoCode ?? null,
      side: trap.side,
      startingFen: STARTING_FEN,
      moves: trap.moves.join(" "),
      pgn: buildTrapPgn(trap),
      criticalMistakePly: trap.criticalMistakePly,
      criticalMistake: trap.criticalMistakeText,
      punishment: trap.punishmentText,
      explanation: trap.explanation,
      defenseMoves: trap.defenseMoves.join(" "),
      defensiveContinuation: trap.defensiveContinuation,
      moveExplanations: jsonAnnotations(trap.moveExplanations),
      tags: [
        trap.side === "WHITE" ? "white-trap" : "black-trap",
        `eco-${(trap.ecoCode ?? "unknown").toLowerCase()}`,
      ],
      difficulty: trap.difficulty,
      isVerified: fens.length === trap.moves.length + 1,
      isPublished: true,
      sourceName: trap.sourceName,
      sourceUrl: trap.sourceUrl,
      sourceLicense: trap.sourceLicense,
      sourceNotes: trap.sourceNotes,
      sourceRetrievedAt: retrievedAt,
    };
    await prisma.trap.upsert({
      where: { slug: trap.slug },
      create: {
        slug: trap.slug,
        ...data,
      },
      update: data,
    });
    stats.traps += 1;
  }
}

async function upsertAcademyLessons(
  prisma: PrismaClient,
  lessons: readonly AcademyLessonContent[],
  stats: ImportStats,
): Promise<void> {
  const retrievedAt = new Date();
  for (const [index, rawLesson] of lessons.entries()) {
    const lesson = parseAcademyLessonContent(rawLesson);
    const data = {
      module: lesson.track === "middlegame" ? ("MIDDLEGAME" as const) : ("ENDGAME" as const),
      title: lesson.title,
      summary: lesson.summary,
      content: lesson as unknown as Prisma.InputJsonValue,
      difficulty: difficultyFromLevel(lesson.level),
      level: lesson.level,
      category: lesson.category,
      objective: lesson.objective,
      estimatedMinutes: lesson.estimatedMinutes,
      sortOrder: index + 1,
      isPublished: true,
      sourceName: lesson.sourceName,
      sourceUrl: lesson.sourceUrl ?? null,
      sourceLicense: lesson.sourceLicense,
      sourceNotes: lesson.sourceNotes,
      sourceRetrievedAt: retrievedAt,
    };
    await prisma.trainingLesson.upsert({
      where: { slug: lesson.slug },
      create: { slug: lesson.slug, ...data },
      update: data,
    });
    if (lesson.track === "middlegame") stats.middlegameLessons += 1;
    else stats.endgameLessons += 1;
  }
}

function checkmateLevel(
  difficulty: CheckmatePatternDefinition["difficulty"],
): "BEGINNER" | "INTERMEDIATE" | "ADVANCED" {
  return difficulty;
}

async function upsertCheckmatePatterns(
  prisma: PrismaClient,
  patterns: readonly CheckmatePatternDefinition[],
  stats: ImportStats,
): Promise<void> {
  const retrievedAt = new Date();
  for (const pattern of patterns) {
    const data = {
      module: "CHECKMATE_PATTERNS" as const,
      title: pattern.name,
      summary: pattern.tagline,
      content: pattern as unknown as Prisma.InputJsonValue,
      difficulty: difficultyFromLevel(checkmateLevel(pattern.difficulty)),
      level: checkmateLevel(pattern.difficulty),
      category: pattern.difficulty.toLowerCase(),
      objective: pattern.tacticalExplanation,
      estimatedMinutes: pattern.moves.length > 5 ? 8 : 4,
      sortOrder: pattern.order,
      isPublished: true,
      sourceName: pattern.sourceName,
      sourceUrl: pattern.sourceUrl ?? null,
      sourceLicense: pattern.sourceLicense,
      sourceNotes: pattern.sourceNotes,
      sourceRetrievedAt: retrievedAt,
    };
    await prisma.trainingLesson.upsert({
      where: { slug: pattern.slug },
      create: { slug: pattern.slug, ...data },
      update: data,
    });
    stats.checkmatePatterns += 1;
  }
}

async function upsertChessStyles(
  prisma: PrismaClient,
  styles: readonly ChessStyleDefinition[],
  assessment: readonly StyleAssessmentExercise[],
  stats: ImportStats,
): Promise<void> {
  const retrievedAt = new Date();
  for (const [index, style] of styles.entries()) {
    const slug = `style-${style.id}`;
    const data = {
      module: "CHESS_STYLES" as const,
      title: style.name,
      summary: style.tagline,
      content: style as unknown as Prisma.InputJsonValue,
      difficulty: "BEGINNER" as const,
      level: "BEGINNER" as const,
      category: "style",
      objective: style.philosophy.slice(0, 500),
      estimatedMinutes: 15,
      sortOrder: index + 1,
      isPublished: true,
      sourceName: style.sourceName,
      sourceUrl: style.sourceUrl ?? null,
      sourceLicense: style.sourceLicense,
      sourceNotes: style.sourceNotes,
      sourceRetrievedAt: retrievedAt,
    };
    await prisma.trainingLesson.upsert({
      where: { slug },
      create: { slug, ...data },
      update: data,
    });
    stats.chessStyles += 1;
  }

  for (const [index, exercise] of assessment.entries()) {
    const data = {
      title: exercise.title,
      sortOrder: index + 1,
      content: exercise as unknown as Prisma.InputJsonValue,
      isPublished: true,
    };
    await prisma.styleAssessmentExercise.upsert({
      where: { slug: exercise.slug },
      create: { slug: exercise.slug, ...data },
      update: data,
    });
    stats.styleAssessmentExercises += 1;
  }
}

export async function importContent(
  prisma: PrismaClient,
  content: LoadedContent,
): Promise<ImportStats> {
  const stats: ImportStats = {
    curatedOpenings: 0,
    referenceOpenings: 0,
    curatedVariations: 0,
    referenceVariations: 0,
    traps: 0,
    middlegameLessons: 0,
    endgameLessons: 0,
    checkmatePatterns: 0,
    chessStyles: 0,
    styleAssessmentExercises: 0,
  };
  const curatedOpeningIds = await upsertCuratedOpenings(
    prisma,
    content.curatedOpenings,
    stats,
  );
  await upsertReferenceOpenings(
    prisma,
    content.curatedOpenings,
    curatedOpeningIds,
    content.referenceLines,
    stats,
  );
  await upsertTraps(prisma, content.traps, curatedOpeningIds, stats);
  await upsertAcademyLessons(prisma, content.academyLessons, stats);
  await upsertCheckmatePatterns(prisma, content.checkmatePatterns, stats);
  await upsertChessStyles(
    prisma,
    content.chessStyles,
    content.styleAssessmentExercises,
    stats,
  );
  return stats;
}
