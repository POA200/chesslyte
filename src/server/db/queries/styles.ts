import "server-only";
import { TrainingModule } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import {
  buildStyleProfileSummary,
  toClientAssessmentExercise,
  toClientStyleExercise,
} from "@/modules/chess-styles/assessment";
import {
  parseChessStyleDefinition,
  parseStyleAssessmentExercise,
} from "@/modules/chess-styles/content-parse";
import type {
  ChessStyleDefinition,
  ChessStyleDetailView,
  ChessStyleExercise,
  ChessStyleLandingData,
  ChessStyleSummary,
  StyleAssessmentPageData,
  StyleAssessmentExercise,
  StyleProfilePageData,
  StyleProfileSummary,
  StyleProgressSummary,
} from "@/modules/chess-styles/types";
import { academyAccuracy } from "@/modules/academy/progress";
import { prisma } from "@/server/db/client";

const lessonSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  sortOrder: true,
  content: true,
  sourceName: true,
  sourceUrl: true,
  sourceLicense: true,
  sourceNotes: true,
} satisfies Prisma.TrainingLessonSelect;

type LessonRow = Prisma.TrainingLessonGetPayload<{ select: typeof lessonSelect }>;

interface LoadedStyle {
  row: LessonRow;
  style: ChessStyleDefinition;
}

function parseRow(row: LessonRow): ChessStyleDefinition {
  if (!row.content) {
    throw new Error(`Chess style "${row.slug}" has no structured content.`);
  }
  const style = parseChessStyleDefinition(row.content);
  if (`style-${style.id}` !== row.slug) {
    throw new Error(`Chess style "${row.slug}" content id mismatch ("${style.id}").`);
  }
  return style;
}

async function loadPublishedStyles(): Promise<LoadedStyle[]> {
  const rows = await prisma.trainingLesson.findMany({
    where: { module: TrainingModule.CHESS_STYLES, isPublished: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: lessonSelect,
  });
  return rows.map((row) => ({ row, style: parseRow(row) }));
}

function progressSummary(
  progress: {
    attempts: number;
    correct: number;
    mastery: number;
    status: "IN_PROGRESS" | "COMPLETED";
  } | null,
): StyleProgressSummary {
  const summary = {
    attempts: progress?.attempts ?? 0,
    correct: progress?.correct ?? 0,
    mastery: progress?.mastery ?? 0,
  };
  return {
    ...summary,
    accuracy: academyAccuracy(summary),
    completed: progress?.status === "COMPLETED",
  };
}

export async function getStylesLandingData(
  userId: string,
): Promise<ChessStyleLandingData> {
  const loaded = await loadPublishedStyles();
  const assessmentCount = await prisma.styleAssessmentExercise.count({
    where: { isPublished: true },
  });
  if (loaded.length === 0) {
    return {
      hasContent: false,
      overview: {
        totalStyles: 0,
        examples: 0,
        historicalGames: 0,
        exercises: 0,
        masteredStyles: 0,
        masteryAverage: 0,
        assessmentAvailable: assessmentCount > 0,
      },
      styles: [],
    };
  }
  const progressRows = await prisma.lessonProgress.findMany({
    where: { userId, lessonId: { in: loaded.map((item) => item.row.id) } },
    select: {
      lessonId: true,
      attempts: true,
      correct: true,
      mastery: true,
      status: true,
    },
  });
  const progressMap = new Map(progressRows.map((row) => [row.lessonId, row]));
  const styles: ChessStyleSummary[] = loaded.map(({ row, style }) => {
    const progress = progressMap.get(row.id) ?? null;
    const summary = progressSummary(progress);
    return {
      id: style.id,
      name: style.name,
      tagline: style.tagline,
      subtopicCount: style.topics.length,
      exampleCount: style.examples.length,
      gameCount: style.examples.filter((example) => example.kind === "game").length,
      exerciseCount: style.exercises.length,
      mastery: summary.mastery,
      attempts: summary.attempts,
      correct: summary.correct,
      accuracy: summary.accuracy,
      completed: summary.completed,
    };
  });
  const masteryAverage =
    styles.length > 0
      ? Math.round(
          (styles.reduce((sum, item) => sum + item.mastery, 0) / styles.length) *
            10,
        ) / 10
      : 0;
  return {
    hasContent: true,
    overview: {
      totalStyles: styles.length,
      examples: loaded.reduce((sum, item) => sum + item.style.examples.length, 0),
      historicalGames: loaded.reduce(
        (sum, item) =>
          sum +
          item.style.examples.filter((example) => example.kind === "game").length,
        0,
      ),
      exercises: loaded.reduce(
        (sum, item) => sum + item.style.exercises.length,
        0,
      ),
      masteredStyles: styles.filter((item) => item.completed).length,
      masteryAverage,
      assessmentAvailable: assessmentCount > 0,
    },
    styles,
  };
}

export async function getStyleDetail(
  styleId: string,
  userId: string,
): Promise<ChessStyleDetailView | null> {
  const loaded = await loadPublishedStyles();
  const found = loaded.find((item) => item.style.id === styleId);
  if (!found) return null;
  const { row, style } = found;
  const progress = await prisma.lessonProgress.findUnique({
    where: { userId_lessonId: { userId, lessonId: row.id } },
    select: { attempts: true, correct: true, mastery: true, status: true },
  });
  return {
    id: style.id,
    lessonId: row.id,
    slug: style.id,
    name: style.name,
    tagline: style.tagline,
    philosophy: style.philosophy,
    typicalPlans: style.typicalPlans,
    strengths: style.strengths,
    weaknesses: style.weaknesses,
    topics: style.topics,
    examples: style.examples,
    exercises: style.exercises.map((exercise) =>
      toClientStyleExercise(style, exercise),
    ),
    trainingAdvice: style.trainingAdvice,
    sourceName: style.sourceName,
    sourceUrl: style.sourceUrl ?? null,
    sourceLicense: style.sourceLicense,
    sourceNotes: style.sourceNotes,
    progress: progressSummary(progress),
  };
}

export async function getStyleTitle(styleId: string): Promise<string | null> {
  const row = await prisma.trainingLesson.findFirst({
    where: {
      slug: `style-${styleId}`,
      module: TrainingModule.CHESS_STYLES,
      isPublished: true,
    },
    select: { content: true, title: true },
  });
  if (!row) return null;
  try {
    return parseChessStyleDefinition(row.content).name;
  } catch {
    return row.title;
  }
}

export async function getStyleExerciseForAction(
  styleId: string,
  exerciseId: string,
): Promise<{
  lessonId: string;
  style: ChessStyleDefinition;
  exercise: ChessStyleExercise;
} | null> {
  const row = await prisma.trainingLesson.findFirst({
    where: {
      slug: `style-${styleId}`,
      module: TrainingModule.CHESS_STYLES,
      isPublished: true,
    },
    select: { id: true, content: true },
  });
  if (!row || !row.content) return null;
  const style = parseChessStyleDefinition(row.content);
  const exercise = style.exercises.find((item) => item.id === exerciseId);
  if (!exercise) return null;
  return { lessonId: row.id, style, exercise };
}

function parseStoredWeights(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, number> = {};
  for (const [key, weight] of Object.entries(value as Record<string, unknown>)) {
    if (typeof weight === "number" && Number.isFinite(weight) && weight > 0) {
      result[key] = weight;
    }
  }
  return result;
}

async function loadPublishedAssessmentExercises(): Promise<
  Array<{ id: string; exercise: StyleAssessmentExercise }>
> {
  const rows = await prisma.styleAssessmentExercise.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: { id: true, slug: true, content: true },
  });
  return rows.map((row) => ({
    id: row.id,
    exercise: parseStyleAssessmentExercise(row.content),
  }));
}

export async function getStyleAssessmentPageData(
  userId: string,
): Promise<StyleAssessmentPageData> {
  const exercises = await loadPublishedAssessmentExercises();
  let latest = await prisma.styleAssessmentSession.findFirst({
    where: { userId },
    orderBy: { startedAt: "desc" },
    include: { responses: true },
  });
  if (!latest && exercises.length > 0) {
    latest = await prisma.styleAssessmentSession.create({
      data: { userId },
      include: { responses: true },
    });
  }

  const answers =
    latest?.responses
      .filter((response) =>
        exercises.some((item) => item.exercise.slug === response.exerciseSlug),
      )
      .map((response) => ({
        exerciseSlug: response.exerciseSlug,
        choiceId: response.choiceId,
      })) ?? [];

  let profile: StyleProfileSummary | null = null;
  if (
    latest?.completedAt &&
    exercises.length > 0 &&
    answers.length >= exercises.length
  ) {
    const responseWeights = latest.responses.map((response) => ({
      weights: parseStoredWeights(response.weights),
    }));
    profile = buildStyleProfileSummary(responseWeights, exercises.length);
  }

  return {
    sessionId: latest?.id ?? null,
    completed: Boolean(latest?.completedAt),
    exercises: exercises.map((item) =>
      toClientAssessmentExercise(item.exercise),
    ),
    answers,
    profile,
  };
}

export async function getStyleProfilePageData(
  userId: string,
): Promise<StyleProfilePageData> {
  const exercises = await loadPublishedAssessmentExercises();
  const total = exercises.length;
  const [latest, completedSessions] = await Promise.all([
    prisma.styleAssessmentSession.findFirst({
      where: { userId, completedAt: { not: null } },
      orderBy: { completedAt: "desc" },
      include: { responses: true },
    }),
    prisma.styleAssessmentSession.count({
      where: { userId, completedAt: { not: null } },
    }),
  ]);
  if (!latest || !latest.completedAt) {
    return {
      profile: null,
      completedAt: null,
      completedSessions,
      assessmentExercises: total,
    };
  }
  const weights = latest.responses.map((response) => ({
    weights: parseStoredWeights(response.weights),
  }));
  const profile = buildStyleProfileSummary(weights, total);
  return {
    profile,
    completedAt: latest.completedAt.toISOString(),
    completedSessions,
    assessmentExercises: total,
  };
}
