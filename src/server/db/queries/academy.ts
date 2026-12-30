import "server-only";
import { TrainingModule } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { parseAcademyLessonContent } from "@/modules/academy/content-parse";
import {
  ACADEMY_LEVEL_LABELS,
  categoriesForTrack,
  getAcademyCategory,
  learningPathsForTrack,
  type AcademyLevel,
  type AcademyTrack,
} from "@/modules/academy/curriculum";
import type {
  AcademyCategoryProgress,
  AcademyDashboardSummary,
  AcademyLandingData,
  AcademyLessonContent,
  AcademyLessonDetailView,
  AcademyLessonSummary,
  AcademyPathProgress,
  AcademyPracticeItem,
  AcademyProgressOverview,
  AcademyRecentAttemptItem,
} from "@/modules/academy/types";
import { serializeAcademyProgress } from "@/server/academy/progress";
import { prisma } from "@/server/db/client";

export const TRACK_MODULE: Record<AcademyTrack, TrainingModule> = {
  middlegame: TrainingModule.MIDDLEGAME,
  endgame: TrainingModule.ENDGAME,
};

export function trackFromModule(module: TrainingModule): AcademyTrack | null {
  if (module === TrainingModule.MIDDLEGAME) return "middlegame";
  if (module === TrainingModule.ENDGAME) return "endgame";
  return null;
}

const TRACK_TITLES: Record<AcademyTrack, string> = {
  middlegame: "Middlegame Academy",
  endgame: "Endgame Academy",
};

const lessonSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  module: true,
  level: true,
  category: true,
  objective: true,
  estimatedMinutes: true,
  sortOrder: true,
  content: true,
  sourceName: true,
  sourceUrl: true,
  sourceLicense: true,
  sourceNotes: true,
  sourceRetrievedAt: true,
} satisfies Prisma.TrainingLessonSelect;

type LessonRow = Prisma.TrainingLessonGetPayload<{ select: typeof lessonSelect }>;
type ProgressRow = {
  attempts: number;
  correct: number;
  mastery: number;
  exerciseCompleted: boolean;
  status: "IN_PROGRESS" | "COMPLETED";
  bestTimeSeconds: number | null;
  lastPracticedAt: Date | null;
};

function parseRowContent(row: { slug: string; content: unknown }): AcademyLessonContent {
  if (!row.content) {
    throw new Error(`Lesson "${row.slug}" has no structured content.`);
  }
  const content = parseAcademyLessonContent(row.content);
  if (content.slug !== row.slug) {
    throw new Error(`Lesson "${row.slug}" content slug does not match.`);
  }
  return content;
}

function toLessonSummary(
  row: LessonRow,
  content: AcademyLessonContent,
  progress: ProgressRow | null | undefined,
): AcademyLessonSummary {
  const track = trackFromModule(row.module) ?? content.track;
  const category = getAcademyCategory(row.category ?? content.category);
  const summaryProgress = serializeAcademyProgress(progress);
  return {
    id: row.id,
    slug: row.slug,
    track,
    title: row.title,
    summary: row.summary ?? content.summary,
    category: row.category ?? content.category,
    categoryLabel: category?.label ?? row.category ?? content.category,
    level: (row.level as AcademyLevel) ?? content.level,
    levelLabel: ACADEMY_LEVEL_LABELS[(row.level as AcademyLevel) ?? content.level],
    estimatedMinutes: row.estimatedMinutes,
    objective: row.objective ?? content.objective,
    exerciseKind: content.exercise.kind,
    evaluationKind: content.exercise.evaluationKind,
    objectiveType:
      content.exercise.kind === "play-vs-engine"
        ? content.exercise.objectiveType
        : null,
    completed: summaryProgress.completed,
    mastery: summaryProgress.mastery,
    attempts: summaryProgress.attempts,
    correct: summaryProgress.correct,
    exerciseCompleted: summaryProgress.exerciseCompleted,
    lastPracticedAt: summaryProgress.lastPracticedAt,
  };
}

function averageMastery(lessons: readonly AcademyLessonSummary[]): number {
  if (lessons.length === 0) return 0;
  const total = lessons.reduce((sum, lesson) => sum + lesson.mastery, 0);
  return Math.round((total / lessons.length) * 10) / 10;
}

function buildPathProgress(
  track: AcademyTrack,
  lessons: readonly AcademyLessonSummary[],
): AcademyPathProgress[] {
  const bySlug = new Map(lessons.map((lesson) => [lesson.slug, lesson]));
  return learningPathsForTrack(track).map((path) => {
    const pathLessons = path.lessonSlugs
      .map((slug) => bySlug.get(slug))
      .filter((lesson): lesson is AcademyLessonSummary => Boolean(lesson));
    const completedLessons = pathLessons.filter((lesson) => lesson.completed).length;
    const nextLesson =
      pathLessons.find((lesson) => !lesson.completed) ??
      [...pathLessons].sort((a, b) => a.mastery - b.mastery)[0] ??
      null;
    return {
      id: path.id,
      title: path.title,
      description: path.description,
      levelLabel: path.levelLabel,
      totalLessons: pathLessons.length,
      completedLessons,
      masteryAverage: averageMastery(pathLessons),
      nextLessonSlug: nextLesson?.slug ?? null,
      nextLessonTitle: nextLesson?.title ?? null,
    };
  });
}

export async function getAcademyLandingData(
  track: AcademyTrack,
  userId: string | null,
): Promise<AcademyLandingData> {
  const moduleName = TRACK_MODULE[track];
  const rows = await prisma.trainingLesson.findMany({
    where: { module: moduleName, isPublished: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: {
      ...lessonSelect,
      progress: userId
        ? {
            where: { userId },
            select: {
              attempts: true,
              correct: true,
              mastery: true,
              exerciseCompleted: true,
              status: true,
              bestTimeSeconds: true,
              lastPracticedAt: true,
            },
          }
        : false,
    },
  });

  const summaries: AcademyLessonSummary[] = rows.map((row) => {
    const content = parseRowContent(row);
    const progressRows = Array.isArray(row.progress) ? row.progress : [];
    return toLessonSummary(row, content, progressRows[0]);
  });

  const categories: AcademyCategoryProgress[] = [];
  const categoriesById = new Map(
    categoriesForTrack(track).map((category) => [category.id, category]),
  );
  for (const summary of summaries) {
    const definition = categoriesById.get(summary.category);
    if (!definition) continue;
    const existing = categories.find((item) => item.id === definition.id);
    if (existing) existing.lessons.push(summary);
    else {
      categories.push({
        id: definition.id,
        label: definition.label,
        description: definition.description,
        totalLessons: 0,
        completedLessons: 0,
        lessons: [summary],
      });
    }
  }
  for (const category of categories) {
    category.totalLessons = category.lessons.length;
    category.completedLessons = category.lessons.filter(
      (lesson) => lesson.completed,
    ).length;
  }
  // Preserve curriculum ordering even when a category somehow has no rows.
  const orderedCategories = categoriesForTrack(track)
    .map(
      (definition) =>
        categories.find((item) => item.id === definition.id) ?? {
          id: definition.id,
          label: definition.label,
          description: definition.description,
          totalLessons: 0,
          completedLessons: 0,
          lessons: [],
        },
    )
    .filter((category) => category.totalLessons > 0 || summaries.length > 0);

  return {
    track,
    trackTitle: TRACK_TITLES[track],
    totalLessons: summaries.length,
    completedLessons: summaries.filter((lesson) => lesson.completed).length,
    exerciseCompletedLessons: summaries.filter(
      (lesson) => lesson.exerciseCompleted,
    ).length,
    masteryAverage: averageMastery(summaries),
    attempts: summaries.reduce((sum, lesson) => sum + lesson.attempts, 0),
    categories: orderedCategories,
    paths: buildPathProgress(track, summaries),
    lessons: summaries,
    hasContent: summaries.length > 0,
  };
}


export async function getAcademyLessonDetail(
  track: AcademyTrack,
  slug: string,
  userId: string | null,
): Promise<AcademyLessonDetailView | null> {
  const moduleName = TRACK_MODULE[track];
  const [row, allLessons] = await Promise.all([
    prisma.trainingLesson.findFirst({
      where: { slug, module: moduleName, isPublished: true },
      select: {
        ...lessonSelect,
        progress: userId
          ? {
              where: { userId },
              select: {
                attempts: true,
                correct: true,
                mastery: true,
                exerciseCompleted: true,
                status: true,
                bestTimeSeconds: true,
                lastPracticedAt: true,
              },
            }
          : false,
      },
    }),
    prisma.trainingLesson.findMany({
      where: { module: moduleName, isPublished: true },
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      select: { slug: true, title: true },
    }),
  ]);
  if (!row) return null;
  const content = parseRowContent(row);
  const progressRows = Array.isArray(row.progress) ? row.progress : [];
  const index = allLessons.findIndex((item) => item.slug === slug);
  const previous = index > 0 ? allLessons[index - 1] : null;
  const next =
    index >= 0 && index < allLessons.length - 1 ? allLessons[index + 1] : null;
  return {
    id: row.id,
    track,
    content,
    progress: serializeAcademyProgress(progressRows[0]),
    previous: previous ? { slug: previous.slug, title: previous.title } : null,
    next: next ? { slug: next.slug, title: next.title } : null,
    sourceName: row.sourceName ?? content.sourceName,
    sourceUrl: row.sourceUrl ?? content.sourceUrl ?? null,
    sourceLicense: row.sourceLicense ?? content.sourceLicense,
    sourceNotes: row.sourceNotes ?? content.sourceNotes,
  };
}

export async function getAcademyLessonForAction(lessonId: string): Promise<{
  id: string;
  slug: string;
  track: AcademyTrack;
  title: string;
  content: AcademyLessonContent;
} | null> {
  const row = await prisma.trainingLesson.findFirst({
    where: { id: lessonId, isPublished: true },
    select: {
      id: true,
      slug: true,
      title: true,
      module: true,
      content: true,
    },
  });
  if (!row) return null;
  const track = trackFromModule(row.module);
  if (!track) return null;
  const content = parseRowContent(row);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    track,
    content,
  };
}

export async function getAcademyLessonTitle(
  track: AcademyTrack,
  slug: string,
): Promise<string | null> {
  const row = await prisma.trainingLesson.findFirst({
    where: { slug, module: TRACK_MODULE[track], isPublished: true },
    select: { title: true },
  });
  return row?.title ?? null;
}

export async function getAcademyProgressOverview(
  userId: string,
): Promise<AcademyProgressOverview> {
  const [middlegame, endgame, attempts] = await Promise.all([
    getAcademyLandingData("middlegame", userId),
    getAcademyLandingData("endgame", userId),
    prisma.academyPracticeAttempt.findMany({
      where: {
        userId,
        lesson: {
          module: {
            in: [TrainingModule.MIDDLEGAME, TrainingModule.ENDGAME],
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        kind: true,
        success: true,
        createdAt: true,
        lesson: {
          select: { slug: true, title: true, module: true },
        },
      },
    }),
  ]);

  const recentAttempts: AcademyRecentAttemptItem[] = attempts
    .map((attempt) => {
      const track = trackFromModule(attempt.lesson.module);
      if (!track) return null;
      return {
        id: attempt.id,
        lessonSlug: attempt.lesson.slug,
        lessonTitle: attempt.lesson.title,
        track,
        kind: attempt.kind,
        success: attempt.success,
        createdAt: attempt.createdAt.toISOString(),
      } satisfies AcademyRecentAttemptItem;
    })
    .filter((item): item is AcademyRecentAttemptItem => Boolean(item));

  const allLessons = [...middlegame.lessons, ...endgame.lessons];
  return {
    totalLessons: allLessons.length,
    completedLessons: allLessons.filter((lesson) => lesson.completed).length,
    masteryAverage: averageMastery(allLessons),
    tracks: [middlegame, endgame],
    recentAttempts,
  };
}

export async function getAcademyPracticeItems(
  track: AcademyTrack,
  userId: string | null,
): Promise<AcademyPracticeItem[]> {
  const moduleName = TRACK_MODULE[track];
  const rows = await prisma.trainingLesson.findMany({
    where: { module: moduleName, isPublished: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      module: true,
      level: true,
      category: true,
      estimatedMinutes: true,
      content: true,
      progress: userId
        ? {
            where: { userId },
            select: {
              attempts: true,
              correct: true,
              mastery: true,
              exerciseCompleted: true,
              status: true,
              bestTimeSeconds: true,
              lastPracticedAt: true,
            },
          }
        : false,
    },
  });
  return rows.map((row) => {
    const content = parseRowContent(row);
    const progressRows = Array.isArray(row.progress) ? row.progress : [];
    const category = getAcademyCategory(row.category ?? content.category);
    const level = ((row.level as AcademyLevel) ?? content.level) as AcademyLevel;
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      track,
      category: row.category ?? content.category,
      categoryLabel: category?.label ?? row.category ?? content.category,
      level,
      levelLabel: ACADEMY_LEVEL_LABELS[level],
      estimatedMinutes: row.estimatedMinutes,
      exercise: content.exercise,
      progress: serializeAcademyProgress(progressRows[0]),
    };
  });
}

export async function getAcademyDashboardSummary(
  userId: string | null,
): Promise<AcademyDashboardSummary> {
  const rows = await prisma.trainingLesson.findMany({
    where: {
      module: { in: [TrainingModule.MIDDLEGAME, TrainingModule.ENDGAME] },
      isPublished: true,
    },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: {
      slug: true,
      title: true,
      module: true,
      sortOrder: true,
      progress: userId
        ? {
            where: { userId },
            select: { status: true, mastery: true },
          }
        : false,
    },
  });
  const sorted = [...rows].sort((a, b) => {
    const trackOrder = (module: TrainingModule) =>
      module === TrainingModule.MIDDLEGAME ? 0 : 1;
    return (
      trackOrder(a.module) - trackOrder(b.module) ||
      a.sortOrder - b.sortOrder ||
      a.title.localeCompare(b.title)
    );
  });
  let completedLessons = 0;
  let masteryTotal = 0;
  let nextLesson: AcademyDashboardSummary["nextLesson"] = null;
  for (const row of sorted) {
    const progressRows = Array.isArray(row.progress) ? row.progress : [];
    const progress = progressRows[0];
    masteryTotal += progress?.mastery ?? 0;
    if (progress?.status === "COMPLETED") {
      completedLessons += 1;
    } else if (!nextLesson) {
      const track = trackFromModule(row.module);
      if (track) {
        nextLesson = { slug: row.slug, title: row.title, track };
      }
    }
  }
  return {
    totalLessons: sorted.length,
    completedLessons,
    masteryAverage:
      sorted.length > 0
        ? Math.round((masteryTotal / sorted.length) * 10) / 10
        : 0,
    nextLesson,
  };
}
