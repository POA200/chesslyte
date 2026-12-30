import "server-only";
import { TrainingModule } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import {
  parseCheckmatePatternContent,
  toClientExercise,
} from "@/modules/checkmate-patterns";
import type {
  CheckmateExerciseStatus,
  CheckmateLandingData,
  CheckmateMasteryOverview,
  CheckmatePatternDefinition,
  CheckmatePatternDetailView,
  CheckmatePatternProgressView,
  CheckmatePatternSummary,
  CheckmatePracticeData,
  CheckmatePracticeExercise,
} from "@/modules/checkmate-patterns";
import { academyAccuracy } from "@/modules/academy/progress";
import { prisma } from "@/server/db/client";

const lessonSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  difficulty: true,
  estimatedMinutes: true,
  sortOrder: true,
  content: true,
  sourceName: true,
  sourceUrl: true,
  sourceLicense: true,
  sourceNotes: true,
} satisfies Prisma.TrainingLessonSelect;

type LessonRow = Prisma.TrainingLessonGetPayload<{ select: typeof lessonSelect }>;

interface LoadedPattern {
  row: LessonRow;
  pattern: CheckmatePatternDefinition;
}

function parseRow(row: LessonRow): CheckmatePatternDefinition {
  if (!row.content) {
    throw new Error(`Checkmate pattern "${row.slug}" has no structured content.`);
  }
  const pattern = parseCheckmatePatternContent(row.content);
  if (pattern.slug !== row.slug) {
    throw new Error(
      `Checkmate pattern "${row.slug}" content slug mismatch ("${pattern.slug}").`,
    );
  }
  return pattern;
}

async function loadPublishedPatterns(): Promise<LoadedPattern[]> {
  const rows = await prisma.trainingLesson.findMany({
    where: {
      module: TrainingModule.CHECKMATE_PATTERNS,
      isPublished: true,
    },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: lessonSelect,
  });
  return rows.map((row) => ({ row, pattern: parseRow(row) }));
}

function progressForPattern(
  progress: {
    attempts: number;
    correct: number;
    mastery: number;
    status: "IN_PROGRESS" | "COMPLETED";
    lastPracticedAt: Date | null;
  } | null,
): CheckmatePatternProgressView {
  const summary = {
    attempts: progress?.attempts ?? 0,
    correct: progress?.correct ?? 0,
    mastery: progress?.mastery ?? 0,
  };
  return {
    ...summary,
    accuracy: academyAccuracy(summary),
    completed: progress?.status === "COMPLETED",
    lastPracticedAt: progress?.lastPracticedAt?.toISOString() ?? null,
  };
}

export async function getCheckmateAcademyData(
  userId: string,
): Promise<CheckmateLandingData> {
  const loaded = await loadPublishedPatterns();
  if (loaded.length === 0) {
    return {
      hasContent: false,
      overview: {
        totalPatterns: 0,
        totalExercises: 0,
        patternsStarted: 0,
        patternsCompleted: 0,
        masteryAverage: 0,
        accuracy: 0,
      },
      patterns: [],
    };
  }

  const progressRows = await prisma.lessonProgress.findMany({
    where: {
      userId,
      lessonId: { in: loaded.map((item) => item.row.id) },
    },
    select: {
      lessonId: true,
      attempts: true,
      correct: true,
      mastery: true,
      status: true,
      lastPracticedAt: true,
    },
  });
  const progressMap = new Map(
    progressRows.map((row) => [row.lessonId, row]),
  );

  const patterns: CheckmatePatternSummary[] = loaded.map(({ row, pattern }) => {
    const progress = progressMap.get(row.id) ?? null;
    const summary = {
      attempts: progress?.attempts ?? 0,
      correct: progress?.correct ?? 0,
      mastery: progress?.mastery ?? 0,
    };
    return {
      slug: pattern.slug,
      name: pattern.name,
      difficulty: pattern.difficulty,
      kind: pattern.kind,
      tagline: pattern.tagline,
      estimatedMinutes: row.estimatedMinutes,
      exerciseCount: pattern.practiceExercises.length,
      mastery: summary.mastery,
      attempts: summary.attempts,
      correct: summary.correct,
      accuracy: academyAccuracy(summary),
      completed: progress?.status === "COMPLETED",
    };
  });

  const totalAttempts = patterns.reduce((sum, item) => sum + item.attempts, 0);
  const totalCorrect = patterns.reduce((sum, item) => sum + item.correct, 0);
  const masteryAverage =
    patterns.length > 0
      ? Math.round(
          (patterns.reduce((sum, item) => sum + item.mastery, 0) /
            patterns.length) *
            10,
        ) / 10
      : 0;

  return {
    hasContent: true,
    overview: {
      totalPatterns: patterns.length,
      totalExercises: patterns.reduce(
        (sum, item) => sum + item.exerciseCount,
        0,
      ),
      patternsStarted: patterns.filter((item) => item.attempts > 0 || item.mastery > 0)
        .length,
      patternsCompleted: patterns.filter((item) => item.completed).length,
      masteryAverage,
      accuracy: academyAccuracy({
        attempts: totalAttempts,
        correct: totalCorrect,
      }),
    },
    patterns,
  };
}

export async function getCheckmatePatternDetail(
  slug: string,
  userId: string,
): Promise<CheckmatePatternDetailView | null> {
  const loaded = await loadPublishedPatterns();
  const found = loaded.find((item) => item.pattern.slug === slug);
  if (!found) return null;
  const progress = await prisma.lessonProgress.findUnique({
    where: {
      userId_lessonId: { userId, lessonId: found.row.id },
    },
    select: {
      attempts: true,
      correct: true,
      mastery: true,
      status: true,
      lastPracticedAt: true,
    },
  });
  const { row, pattern } = found;
  const allPatterns = loaded.map((item) => item.pattern);
  return {
    id: row.id,
    slug: pattern.slug,
    name: pattern.name,
    difficulty: pattern.difficulty,
    kind: pattern.kind,
    tagline: pattern.tagline,
    description: pattern.description,
    startFen: pattern.startFen,
    moves: pattern.moves,
    annotations: pattern.annotations,
    tacticalExplanation: pattern.tacticalExplanation,
    pieceCoordination: pattern.pieceCoordination,
    whyDefenseFails: pattern.whyDefenseFails,
    alternativeDefenses: pattern.alternativeDefenses,
    exercises: pattern.practiceExercises.map((exercise) =>
      toClientExercise(pattern, exercise, allPatterns),
    ),
    sourceName: pattern.sourceName,
    sourceUrl: pattern.sourceUrl ?? null,
    sourceLicense: pattern.sourceLicense,
    sourceNotes: pattern.sourceNotes,
    progress: progressForPattern(progress),
  };
}

export async function getCheckmatePatternTitle(
  slug: string,
): Promise<string | null> {
  const row = await prisma.trainingLesson.findFirst({
    where: {
      slug,
      module: TrainingModule.CHECKMATE_PATTERNS,
      isPublished: true,
    },
    select: { title: true },
  });
  return row?.title ?? null;
}

export async function getCheckmatePatternForAction(slug: string): Promise<{
  lessonId: string;
  slug: string;
  pattern: CheckmatePatternDefinition;
} | null> {
  const row = await prisma.trainingLesson.findFirst({
    where: {
      slug,
      module: TrainingModule.CHECKMATE_PATTERNS,
      isPublished: true,
    },
    select: { id: true, slug: true, content: true },
  });
  if (!row || !row.content) return null;
  const pattern = parseCheckmatePatternContent(row.content);
  return { lessonId: row.id, slug: row.slug, pattern };
}

function exerciseIdFromMoves(moves: unknown): string | null {
  if (
    moves &&
    typeof moves === "object" &&
    !Array.isArray(moves) &&
    typeof (moves as Record<string, unknown>).exerciseId === "string"
  ) {
    return (moves as Record<string, unknown>).exerciseId as string;
  }
  return null;
}

export async function getCheckmatePracticeData(
  userId: string,
): Promise<CheckmatePracticeData> {
  const loaded = await loadPublishedPatterns();
  if (loaded.length === 0) {
    return {
      hasContent: false,
      overview: {
        attempted: 0,
        totalExercises: 0,
        accuracy: 0,
        mastery: 0,
        patternsStarted: 0,
        patternsMastered: 0,
      },
      exercises: [],
      statusByExercise: {},
    };
  }

  const allPatterns = loaded.map((item) => item.pattern);
  const exercises = loaded.flatMap(({ pattern }) =>
    pattern.practiceExercises.map((exercise) =>
      toClientExercise(pattern, exercise, allPatterns),
    ),
  );
  const lessonIds = loaded.map((item) => item.row.id);
  const [attempts, progressRows] = await Promise.all([
    prisma.academyPracticeAttempt.findMany({
      where: {
        userId,
        lessonId: { in: lessonIds },
      },
      select: { lessonId: true, success: true, moves: true },
    }),
    prisma.lessonProgress.findMany({
      where: { userId, lessonId: { in: lessonIds } },
      select: {
        lessonId: true,
        attempts: true,
        correct: true,
        mastery: true,
        status: true,
      },
    }),
  ]);

  const statusByExercise: Record<string, CheckmateExerciseStatus> = {};
  let totalAttempts = 0;
  let totalCorrect = 0;
  for (const attempt of attempts) {
    const exerciseId = exerciseIdFromMoves(attempt.moves);
    if (!exerciseId) continue;
    const current = statusByExercise[exerciseId] ?? {
      attempted: false,
      solved: false,
      attempts: 0,
      correct: 0,
    };
    current.attempted = true;
    current.attempts += 1;
    if (attempt.success) {
      current.correct += 1;
      current.solved = true;
    }
    statusByExercise[exerciseId] = current;
    totalAttempts += 1;
    if (attempt.success) totalCorrect += 1;
  }

  const progressByLesson = new Map(
    progressRows.map((row) => [row.lessonId, row]),
  );
  const masteryValues = lessonIds.map(
    (lessonId) => progressByLesson.get(lessonId)?.mastery ?? 0,
  );
  const mastery =
    masteryValues.length > 0
      ? Math.round(
          (masteryValues.reduce((sum, value) => sum + value, 0) /
            masteryValues.length) *
            10,
        ) / 10
      : 0;
  const overview: CheckmateMasteryOverview = {
    attempted: Object.keys(statusByExercise).length,
    totalExercises: exercises.length,
    accuracy: academyAccuracy({
      attempts: totalAttempts,
      correct: totalCorrect,
    }),
    mastery,
    patternsStarted: progressRows.filter(
      (row) => row.attempts > 0 || row.mastery > 0,
    ).length,
    patternsMastered: progressRows.filter((row) => row.status === "COMPLETED")
      .length,
  };

  return {
    hasContent: true,
    overview,
    exercises,
    statusByExercise,
  };
}

export function findCheckmateExercise(
  pattern: CheckmatePatternDefinition,
  exerciseId: string,
): CheckmatePracticeExercise | null {
  return (
    pattern.practiceExercises.find((exercise) => exercise.id === exerciseId) ??
    null
  );
}
