import "server-only";
import { prisma } from "@/server/db/client";
import type {
  CuratedPracticeOpening,
  OpeningDetailView,
  OpeningLibraryItem,
  OpeningVariationView,
  PracticeLineOption,
  ReferenceVariationExplorerItem,
  RepertoireView,
  SerializedPracticeProgress,
  TrapDetailView,
  TrapLibraryItem,
} from "@/modules/openings/view-types";
import type { MoveAnnotation } from "@/modules/openings/types";
import { STARTING_FEN } from "@/modules/chess/game";

function toIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function serializePracticeProgress(
  progress: {
    attempts: number;
    correct: number;
    streak: number;
    bestStreak: number;
    mastery: number;
    easeFactor: number;
    intervalDays: number;
    lastPracticedAt: Date | null;
    nextReviewAt: Date | null;
  } | null | undefined,
): SerializedPracticeProgress | null {
  if (!progress) return null;
  return {
    attempts: progress.attempts,
    correct: progress.correct,
    streak: progress.streak,
    bestStreak: progress.bestStreak,
    mastery: progress.mastery,
    easeFactor: progress.easeFactor,
    intervalDays: progress.intervalDays,
    lastPracticedAt: toIso(progress.lastPracticedAt),
    nextReviewAt: toIso(progress.nextReviewAt),
  };
}

function toAnnotations(value: unknown): MoveAnnotation[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is MoveAnnotation =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as MoveAnnotation).ply === "number" &&
        typeof (item as MoveAnnotation).san === "string" &&
        typeof (item as MoveAnnotation).text === "string",
    )
    .map((item) => ({ ply: item.ply, san: item.san, text: item.text }));
}

export async function listOpeningsLibrary(
  userId: string | null,
): Promise<OpeningLibraryItem[]> {
  const [openings, counts, progress] = await Promise.all([
    prisma.opening.findMany({
      where: { isPublished: true },
      orderBy: [{ isCurated: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        family: true,
        ecoCode: true,
        side: true,
        difficulty: true,
        style: true,
        popularity: true,
        isCurated: true,
        recommendedSkill: true,
        description: true,
      },
    }),
    prisma.openingVariation.groupBy({
      by: ["openingId", "isCurated"],
      _count: { _all: true },
    }),
    userId
      ? prisma.openingProgress.findMany({
          where: { userId },
          select: { openingId: true, favorite: true, completed: true },
        })
      : Promise.resolve([]),
  ]);

  const countMap = new Map<string, { curated: number; reference: number }>();
  for (const row of counts) {
    const entry = countMap.get(row.openingId) ?? { curated: 0, reference: 0 };
    if (row.isCurated) entry.curated += row._count._all;
    else entry.reference += row._count._all;
    countMap.set(row.openingId, entry);
  }
  const progressMap = new Map(progress.map((p) => [p.openingId, p]));

  return openings.map((opening) => {
    const entry = countMap.get(opening.id) ?? { curated: 0, reference: 0 };
    const userProgress = progressMap.get(opening.id);
    return {
      ...opening,
      variationCount: entry.curated + entry.reference,
      referenceLineCount: entry.reference,
      favorite: userProgress?.favorite ?? false,
      completed: userProgress?.completed ?? false,
    };
  });
}


export async function getOpeningNameForMetadata(
  slug: string,
): Promise<string | null> {
  const opening = await prisma.opening.findUnique({
    where: { slug },
    select: { name: true },
  });
  return opening?.name ?? null;
}

export async function getTrapTitleForMetadata(
  slug: string,
): Promise<string | null> {
  const trap = await prisma.trap.findUnique({
    where: { slug },
    select: { title: true },
  });
  return trap?.title ?? null;
}

export async function getOpeningDetail(
  slug: string,
  userId: string | null,
): Promise<OpeningDetailView | null> {
  const opening = await prisma.opening.findFirst({
    where: { slug, isPublished: true },
    include: {
      progress: userId
        ? { where: { userId }, select: { favorite: true, completed: true } }
        : false,
      variations: {
        orderBy: [{ isCurated: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          slug: true,
          name: true,
          ecoCode: true,
          moves: true,
          fen: true,
          description: true,
          isMainLine: true,
          isCurated: true,
          sortOrder: true,
          moveExplanations: true,
          sourceName: true,
          sourceUrl: true,
          sourceLicense: true,
        },
      },
    },
  });
  if (!opening) return null;
  const curatedVariations: OpeningVariationView[] = [];
  const referenceVariations: OpeningVariationView[] = [];
  for (const variation of opening.variations) {
    const view: OpeningVariationView = {
      id: variation.id,
      slug: variation.slug,
      name: variation.name,
      ecoCode: variation.ecoCode,
      moves: variation.moves,
      fen: variation.fen,
      description: variation.description,
      isMainLine: variation.isMainLine,
      isCurated: variation.isCurated,
      sortOrder: variation.sortOrder,
      annotations:
        variation.isCurated || variation.moves === opening.mainLineMoves
          ? toAnnotations(variation.moveExplanations)
          : [],
      sourceName: variation.sourceName,
      sourceUrl: variation.sourceUrl,
      sourceLicense: variation.sourceLicense,
    };
    if (variation.isCurated) curatedVariations.push(view);
    else referenceVariations.push(view);
  }
  const userProgress = Array.isArray(opening.progress)
    ? opening.progress[0]
    : undefined;
  return {
    id: opening.id,
    slug: opening.slug,
    name: opening.name,
    family: opening.family,
    ecoCode: opening.ecoCode,
    side: opening.side,
    difficulty: opening.difficulty,
    style: opening.style,
    popularity: opening.popularity,
    recommendedSkill: opening.recommendedSkill,
    description: opening.description,
    history: opening.history,
    strategicPlans: opening.strategicPlans,
    pawnStructures: opening.pawnStructures,
    tacticalMotifs: opening.tacticalMotifs,
    strengths: opening.strengths,
    weaknesses: opening.weaknesses,
    commonMistakes: opening.commonMistakes,
    mainLineMoves: opening.mainLineMoves,
    isCurated: opening.isCurated,
    sourceName: opening.sourceName,
    sourceUrl: opening.sourceUrl,
    sourceLicense: opening.sourceLicense,
    sourceNotes: opening.sourceNotes,
    sourceRetrievedAt: toIso(opening.sourceRetrievedAt),
    favorite: userProgress?.favorite ?? false,
    completed: userProgress?.completed ?? false,
    curatedVariations,
    referenceVariations,
    referenceTotal: referenceVariations.length,
  };
}

export async function getVariationAnnotations(variationId: string): Promise<{
  id: string;
  name: string;
  ecoCode: string | null;
  moves: string;
  description: string | null;
  annotations: MoveAnnotation[];
  sourceName: string | null;
  sourceUrl: string | null;
  sourceLicense: string | null;
} | null> {
  const variation = await prisma.openingVariation.findFirst({
    where: { id: variationId, opening: { isPublished: true } },
    select: {
      id: true,
      name: true,
      ecoCode: true,
      moves: true,
      description: true,
      moveExplanations: true,
      sourceName: true,
      sourceUrl: true,
      sourceLicense: true,
    },
  });
  if (!variation) return null;
  return { ...variation, annotations: toAnnotations(variation.moveExplanations) };
}

export async function listCuratedOpeningsForPractice(
  userId: string | null,
): Promise<CuratedPracticeOpening[]> {
  const openings = await prisma.opening.findMany({
    where: { isPublished: true, isCurated: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      side: true,
      variations: {
        where: { isCurated: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          moves: true,
          openingId: true,
        },
      },
    },
  });
  const variationIds = openings.flatMap((o) => o.variations.map((v) => v.id));
  const progress = userId && variationIds.length > 0
    ? await prisma.openingPracticeProgress.findMany({
        where: {
          userId,
          variationId: { in: variationIds },
        },
      })
    : [];
  const progressByVariation = new Map(
    progress.filter((p) => p.variationId).map((p) => [p.variationId as string, p]),
  );
  return openings.map((opening) => ({
    id: opening.id,
    slug: opening.slug,
    name: opening.name,
    side: opening.side,
    variations: opening.variations.map<PracticeLineOption>((variation) => ({
      key: `variation:${variation.id}`,
      targetKey: `variation:${variation.id}`,
      name: variation.name,
      moves: variation.moves,
      startFen: STARTING_FEN,
      sourceLabel: opening.name,
      openingId: opening.id,
      openingSlug: opening.slug,
      variationId: variation.id,
      repertoireItemId: null,
      progress: serializePracticeProgress(progressByVariation.get(variation.id)),
    })),
  }));
}

export async function listRepertoires(userId: string): Promise<RepertoireView[]> {
  const repertoires = await prisma.openingRepertoire.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: {
      items: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          opening: { select: { slug: true, name: true } },
          variation: { select: { name: true } },
        },
      },
    },
  });
  const itemIds = repertoires.flatMap((r) => r.items.map((item) => item.id));
  const progress = itemIds.length > 0
    ? await prisma.openingPracticeProgress.findMany({
        where: { userId, repertoireItemId: { in: itemIds } },
      })
    : [];
  const progressByItem = new Map(
    progress
      .filter((p) => p.repertoireItemId)
      .map((p) => [p.repertoireItemId as string, p]),
  );
  return repertoires.map((repertoire) => ({
    id: repertoire.id,
    name: repertoire.name,
    side: repertoire.side,
    description: repertoire.description,
    itemCount: repertoire.items.length,
    items: repertoire.items.map((item) => ({
      id: item.id,
      repertoireId: item.repertoireId,
      name: item.name,
      moves: item.moves,
      startFen: item.startFen,
      notes: item.notes,
      sortOrder: item.sortOrder,
      openingId: item.openingId,
      openingSlug: item.opening?.slug ?? null,
      openingName: item.opening?.name ?? null,
      variationId: item.variationId,
      variationName: item.variation?.name ?? null,
      progress: serializePracticeProgress(progressByItem.get(item.id)),
    })),
  }));
}

export async function listOpeningsSimple(): Promise<
  { id: string; slug: string; name: string; side: string }[]
> {
  return prisma.opening.findMany({
    where: { isPublished: true, isCurated: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, slug: true, name: true, side: true },
  });
}

export async function listTrapsLibrary(userId: string | null): Promise<TrapLibraryItem[]> {
  const [traps, progress] = await Promise.all([
    prisma.trap.findMany({
      where: { isPublished: true },
      orderBy: [{ difficulty: "asc" }, { title: "asc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        openingLabel: true,
        opening: { select: { slug: true } },
        ecoCode: true,
        side: true,
        difficulty: true,
        isVerified: true,
        moves: true,
      },
    }),
    userId
      ? prisma.trapProgress.findMany({ where: { userId } })
      : Promise.resolve([]),
  ]);
  const progressByTrap = new Map(progress.map((p) => [p.trapId, p]));
  return traps.map((trap) => {
    const p = progressByTrap.get(trap.id);
    return {
      id: trap.id,
      slug: trap.slug,
      title: trap.title,
      description: trap.description,
      openingLabel: trap.openingLabel,
      openingSlug: trap.opening?.slug ?? null,
      ecoCode: trap.ecoCode,
      side: trap.side,
      difficulty: trap.difficulty,
      isVerified: trap.isVerified,
      learnCompleted: p?.learnCompleted ?? false,
      practiceCompleted: p?.practiceCompleted ?? false,
      defenseCompleted: p?.defenseCompleted ?? false,
      attempts: p?.attempts ?? 0,
      correct: p?.correct ?? 0,
      moveCount: trap.moves.trim().split(/\s+/).filter(Boolean).length,
    };
  });
}

export async function getTrapDetail(
  slug: string,
  userId: string | null,
): Promise<TrapDetailView | null> {
  const trap = await prisma.trap.findFirst({
    where: { slug, isPublished: true },
    include: {
      opening: { select: { slug: true } },
      progress: userId ? { where: { userId } } : false,
    },
  });
  if (!trap) return null;
  const p = Array.isArray(trap.progress) ? trap.progress[0] : undefined;
  return {
    id: trap.id,
    slug: trap.slug,
    title: trap.title,
    description: trap.description,
    openingLabel: trap.openingLabel,
    openingSlug: trap.opening?.slug ?? null,
    ecoCode: trap.ecoCode,
    side: trap.side,
    difficulty: trap.difficulty,
    isVerified: trap.isVerified,
    learnCompleted: p?.learnCompleted ?? false,
    practiceCompleted: p?.practiceCompleted ?? false,
    defenseCompleted: p?.defenseCompleted ?? false,
    attempts: p?.attempts ?? 0,
    correct: p?.correct ?? 0,
    moveCount: trap.moves.trim().split(/\s+/).filter(Boolean).length,
    startingFen: trap.startingFen,
    moves: trap.moves,
    pgn: trap.pgn,
    criticalMistakePly: trap.criticalMistakePly,
    criticalMistake: trap.criticalMistake,
    punishment: trap.punishment,
    explanation: trap.explanation,
    defenseMoves: trap.defenseMoves,
    defensiveContinuation: trap.defensiveContinuation,
    moveExplanations: toAnnotations(trap.moveExplanations),
    tags: trap.tags,
    sourceName: trap.sourceName,
    sourceUrl: trap.sourceUrl,
    sourceLicense: trap.sourceLicense,
    sourceNotes: trap.sourceNotes,
    openingId: trap.openingId,
  };
}

export async function listReferenceVariationsForExplorer(): Promise<
  ReferenceVariationExplorerItem[]
> {
  const rows = await prisma.openingVariation.findMany({
    where: { isCurated: false, opening: { isPublished: true } },
    orderBy: [{ name: "asc" }],
    select: {
      id: true,
      name: true,
      ecoCode: true,
      moves: true,
      opening: {
        select: { name: true, slug: true, family: true, side: true },
      },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    ecoCode: row.ecoCode,
    moves: row.moves,
    openingName: row.opening.name,
    openingSlug: row.opening.slug,
    family: row.opening.family,
    side: row.opening.side,
  }));
}
