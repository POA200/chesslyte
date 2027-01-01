import "server-only";
import { TrainingModule } from "@/generated/prisma/client";
import { getPuzzleCategory } from "@/modules/puzzles/categories";
import { getStyleProfilePageData } from "@/server/db/queries/styles";
import { prisma } from "@/server/db/client";
import type {
  CoachPlan,
  CoachPlanRecommendation,
  CoachThemeStat,
} from "@/modules/ai-assistant/types";

function difficultyFromRating(rating: number): CoachPlan["level"] {
  if (rating < 1200) return "BEGINNER";
  if (rating < 1700) return "INTERMEDIATE";
  return "ADVANCED";
}

function categoryIdForPuzzle(puzzle: {
  categories: string[];
  primaryCategory: string | null;
}): string | null {
  return (
    puzzle.categories[0] ??
    puzzle.primaryCategory ??
    null
  );
}

async function computeWeakThemes(userId: string): Promise<CoachThemeStat[]> {
  const attempts = await prisma.puzzleAttempt.findMany({
    where: { userId },
    orderBy: { attemptedAt: "desc" },
    take: 400,
    select: {
      solved: true,
      puzzle: {
        select: { categories: true, primaryCategory: true },
      },
    },
  });
  const stats = new Map<string, { attempts: number; solved: number }>();
  for (const attempt of attempts) {
    const id = categoryIdForPuzzle(attempt.puzzle);
    if (!id) continue;
    const entry = stats.get(id) ?? { attempts: 0, solved: 0 };
    entry.attempts += 1;
    if (attempt.solved) entry.solved += 1;
    stats.set(id, entry);
  }
  return [...stats.entries()]
    .filter(([, value]) => value.attempts >= 2)
    .map(([theme, value]) => ({
      theme,
      label: getPuzzleCategory(theme)?.label ?? theme,
      attempts: value.attempts,
      solved: value.solved,
      accuracy: Math.round((value.solved / value.attempts) * 100),
    }))
    .sort((a, b) => {
      if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
      if (a.attempts !== b.attempts) return b.attempts - a.attempts;
      return a.label.localeCompare(b.label);
    })
    .slice(0, 4);
}

export async function getCoachPlan(userId: string): Promise<CoachPlan> {
  const [statsRow, weakThemes, styleProfileData, lessons, openings, userSettings] =
    await Promise.all([
      prisma.userStatistics.findUnique({ where: { userId } }),
      computeWeakThemes(userId),
      getStyleProfilePageData(userId),
      prisma.trainingLesson.findMany({
        where: { isPublished: true },
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          module: true,
          level: true,
          difficulty: true,
          category: true,
          estimatedMinutes: true,
          progress: {
            where: { userId },
            select: { status: true, mastery: true },
          },
        },
        orderBy: [{ module: "asc" }, { sortOrder: "asc" }],
        take: 500,
      }),
      prisma.opening.findMany({
        where: { isPublished: true, isCurated: true },
        select: {
          id: true,
          slug: true,
          name: true,
          side: true,
          difficulty: true,
          progress: {
            where: { userId },
            select: { completed: true },
          },
        },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        take: 120,
      }),
      prisma.userSettings.findUnique({
        where: { userId },
        select: {
          preferredTrainingCategories: true,
          defaultLessonDifficulty: true,
        },
      }),
    ]);

  const puzzleRating = statsRow?.puzzleRating ?? 1200;
  const puzzlesAttempted = statsRow?.puzzlesAttempted ?? 0;
  const puzzlesSolved = statsRow?.puzzlesSolved ?? 0;
  const lessonsCompleted = statsRow?.lessonsCompleted ?? 0;
  const gamesPlayed = statsRow?.gamesPlayed ?? 0;
  const level = difficultyFromRating(puzzleRating);
  const lessonDifficulty = userSettings?.defaultLessonDifficulty ?? level;
  const levelReason =
    puzzlesAttempted < 5
      ? `Based on a starting puzzle level (${puzzleRating}) with limited puzzle history`
      : `Based on your puzzle practice rating of ${puzzleRating}`;

  const recommendations: CoachPlanRecommendation[] = [];
  const pushRecommendation = (recommendation: CoachPlanRecommendation) => {
    if (recommendations.some((item) => item.href === recommendation.href)) return;
    recommendations.push(recommendation);
  };

  const weakest = weakThemes[0];
  if (weakest) {
    pushRecommendation({
      id: `theme-${weakest.theme}`,
      category: "tactics",
      title: `Practise ${weakest.label}`,
      reason: `Your recorded accuracy in ${weakest.label} is ${weakest.accuracy}% across ${weakest.attempts} attempts.`,
      href: `/puzzles/train?mode=theme&theme=${encodeURIComponent(weakest.theme)}`,
    });
  } else if (puzzlesAttempted < 10) {
    pushRecommendation({
      id: "tactics-baseline",
      category: "tactics",
      title: "Solve a baseline set of recommended puzzles",
      reason:
        puzzlesAttempted > 0
          ? `You have ${puzzlesAttempted} recorded puzzle attempts so far. A few more will reveal your weaker themes.`
          : "You have no recorded puzzle attempts yet, so start with a short recommended set.",
      href: "/puzzles/train?mode=recommended",
    });
  } else {
    pushRecommendation({
      id: "tactics-mixed",
      category: "tactics",
      title: "Mixed tactical practice",
      reason: "Keep sharp with a mixed set; no theme has enough errors to stand out as a priority.",
      href: "/puzzles/train?mode=rated",
    });
  }

  // Lesson selection helper: unstarted first, then lowest mastery.
  const selectLessons = (
    module: TrainingModule,
    count: number,
    levelFilter?: "same" | "all",
  ) =>
    lessons
      .filter((lesson) => lesson.module === module)
      .filter((lesson) => {
        if (levelFilter !== "same") return true;
        if (lessonDifficulty === "BEGINNER") return lesson.difficulty === "BEGINNER" || lesson.level === "BEGINNER";
        if (lessonDifficulty === "INTERMEDIATE") {
          return lesson.difficulty !== "ADVANCED" && lesson.level !== "ADVANCED" && lesson.level !== "EXPERT" && lesson.level !== "MASTER";
        }
        return true;
      })
      .map((lesson) => ({
        ...lesson,
        mastery: lesson.progress[0]?.mastery ?? 0,
        started: Boolean(lesson.progress[0]),
      }))
      .sort((a, b) => {
        if (a.started !== b.started) return a.started ? 1 : -1;
        if (a.mastery !== b.mastery) return a.mastery - b.mastery;
        return a.title.localeCompare(b.title);
      })
      .slice(0, count);

  const nextMiddlegame = selectLessons(TrainingModule.MIDDLEGAME, 1, "same")[0];
  if (nextMiddlegame) {
    pushRecommendation({
      id: `middlegame-${nextMiddlegame.slug}`,
      category: "middlegame",
      title: nextMiddlegame.title,
      reason: nextMiddlegame.started
        ? `Continue this middlegame lesson (mastery ${nextMiddlegame.mastery}/5).`
        : "This published middlegame lesson is a good next step for your level.",
      href: `/learn/middlegame/${nextMiddlegame.slug}`,
      estimatedMinutes: nextMiddlegame.estimatedMinutes,
    });
  }

  const nextEndgame = selectLessons(TrainingModule.ENDGAME, 1, "same")[0];
  if (nextEndgame) {
    pushRecommendation({
      id: `endgame-${nextEndgame.slug}`,
      category: "endgame",
      title: nextEndgame.title,
      reason: nextEndgame.started
        ? `Revisit this endgame lesson (mastery ${nextEndgame.mastery}/5).`
        : "Strengthen your endgame technique with this published lesson.",
      href: `/learn/endgames/${nextEndgame.slug}`,
      estimatedMinutes: nextEndgame.estimatedMinutes,
    });
  }

  const nextCheckmate = selectLessons(TrainingModule.CHECKMATE_PATTERNS, 2, "same")[0];
  if (nextCheckmate) {
    pushRecommendation({
      id: `checkmate-${nextCheckmate.slug}`,
      category: "checkmate",
      title: nextCheckmate.title,
      reason: nextCheckmate.started
        ? `Practise this mating pattern (mastery ${nextCheckmate.mastery}/5).`
        : "Add this checkmate pattern to your mating-pattern toolkit.",
      href: `/learn/checkmate-patterns/${nextCheckmate.slug}`,
      estimatedMinutes: nextCheckmate.estimatedMinutes,
    });
  }

  const openingCandidates = openings
    .map((opening) => ({
      ...opening,
      started: opening.progress.length > 0,
      completed: opening.progress.some((row) => row.completed),
    }))
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.started !== b.started) return a.started ? 1 : -1;
      return a.name.localeCompare(b.name);
    });
  const nextOpening =
    openingCandidates.find(
      (opening) =>
        !opening.completed &&
        opening.difficulty === level,
    ) ?? openingCandidates.find((opening) => !opening.completed) ?? openingCandidates[0];
  if (nextOpening) {
    pushRecommendation({
      id: `opening-${nextOpening.slug}`,
      category: "opening",
      title: nextOpening.name,
      reason: nextOpening.started
        ? "Continue building this opening into your repertoire."
        : "Study a fundamental opening idea and its typical plans.",
      href: `/learn/openings/${nextOpening.slug}`,
    });
  }

  const profile = styleProfileData.profile;
  if (profile && profile.weakerAreas.length > 0) {
    const weakestStyle = profile.weakerAreas[0];
    pushRecommendation({
      id: `style-${weakestStyle.styleId}`,
      category: "styles",
      title: `Explore ${weakestStyle.styleName}`,
      reason: `Your style assessment showed a relatively lower tendency score for ${weakestStyle.label}. Practise this style to broaden your choices.`,
      href: `/learn/chess-styles/${weakestStyle.styleId}`,
    });
  } else if (!profile) {
    pushRecommendation({
      id: "style-assessment",
      category: "styles",
      title: "Take the chess style assessment",
      reason: "No completed style assessment is recorded yet; it measures practical playing tendencies across positions.",
      href: "/learn/chess-styles/assessment",
    });
  }

  if (gamesPlayed < 3) {
    pushRecommendation({
      id: "multiplayer-practice",
      category: "multiplayer",
      title: "Play a private game against a friend",
      reason:
        gamesPlayed === 0
          ? "You have no completed multiplayer games recorded yet. A casual game puts your training into practice."
          : `You have completed ${gamesPlayed} multiplayer game${gamesPlayed === 1 ? "" : "s"} so far.`,
      href: "/play/friend",
    });
  }

  const styleProfile = (profile?.results ?? [])
    .slice()
    .sort((a, b) => b.share - a.share)
    .slice(0, 3)
    .map((item) => ({ styleName: item.styleName, share: item.share }));

  const summaryParts = [
    `${puzzlesSolved} of ${puzzlesAttempted} recorded puzzles solved`,
    `${lessonsCompleted} lessons completed`,
    `${gamesPlayed} multiplayer games`,
  ];
  const summary = weakest
    ? `${summaryParts.join(", ")}. The clearest recorded weakness is ${weakest.label} at ${weakest.accuracy}% accuracy.`
    : `${summaryParts.join(", ")}. There is not yet enough puzzle history to identify a single weak tactical theme.`;

  const preferredCategoryMap: Record<string, string> = {
    tactics: "tactics",
    openings: "opening",
    middlegame: "middlegame",
    endgames: "endgame",
    checkmate: "checkmate",
    styles: "styles",
  };
  const preferredOrder = (userSettings?.preferredTrainingCategories ?? [])
    .map((category) => preferredCategoryMap[category])
    .filter(Boolean);
  if (preferredOrder.length > 0) {
    const priority = (category: string) => {
      const index = preferredOrder.indexOf(category);
      return index === -1 ? preferredOrder.length : index;
    };
    recommendations.sort((a, b) => priority(a.category) - priority(b.category));
  }

  return {
    generatedAt: new Date().toISOString(),
    level,
    levelReason,
    summary,
    weakTacticalThemes: weakThemes,
    recommendations: recommendations.slice(0, 7),
    stats: {
      puzzleRating,
      puzzlesAttempted,
      puzzlesSolved,
      lessonsCompleted,
      gamesPlayed,
      styleProfile,
    },
  };
}
