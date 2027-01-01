import "server-only";
import {
  ActivityResult,
  ActivityType,
  GameResult,
  GameStatus,
  LessonStatus,
  TrainingModule,
  type GameVisibility,
  type ProfileVisibility,
} from "@/generated/prisma/client";
import {
  ACTIVITY_MODULE_LABELS,
  ACTIVITY_RESULT_LABELS,
  ACTIVITY_TYPE_LABELS,
  isManualLessonEvent,
  type ActivityModuleName,
  type ActivityResultName,
  type ActivityTypeName,
} from "@/modules/progress/types";
import { prisma } from "@/server/db/client";
import { ensureAchievementCatalog } from "@/server/progress/achievements";
import {
  getLeaderboardPositionSummary,
  type LeaderboardPositionSummary,
} from "@/server/leaderboards/queries";
import { getTimeControlByClock } from "@/modules/multiplayer/types";

export interface ProfileAchievement {
  slug: string;
  name: string;
  description: string;
  category: string;
  icon: string | null;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface ProfileActivity {
  id: string;
  type: ActivityTypeName;
  module: ActivityModuleName;
  result: ActivityResultName;
  typeLabel: string;
  moduleLabel: string;
  resultLabel: string;
  sourceLabel: string | null;
  xpAwarded: number;
  durationSeconds: number | null;
  occurredAt: string;
}

export interface ProfileGame {
  id: string;
  opponent: string;
  color: "white" | "black";
  outcome: "win" | "loss" | "draw";
  outcomeLabel: string;
  timeControlLabel: string;
  endedAt: string | null;
}

export interface ProfileLearningSummary {
  middlegame: { completed: number; total: number };
  endgame: { completed: number; total: number };
  openingPracticeLines: number;
  checkmateExercisesSolved: number;
  styleAssessmentCompleted: boolean;
}

export interface ProfileStatistics {
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
  puzzleRating: number;
  puzzlePeakRating: number;
  puzzlesSolved: number;
  puzzlesAttempted: number;
  lessonsCompleted: number;
  gamesPlayed: number;
  gamesWon: number;
  gamesDrawn: number;
  gamesLost: number;
  minutesStudied: number;
}

export interface ProfilePageData {
  viewerIsOwn: boolean;
  canView: boolean;
  restrictedReason: "private" | "friends_only" | null;
  profileVisibility: ProfileVisibility;
  gameVisibility: GameVisibility;
  recentGamesHidden: boolean;
  user: {
    id: string;
    username: string;
    displayName: string;
    bio: string | null;
    countryCode: string | null;
    avatarUrl: string | null;
    joinedAt: string;
  };
  statistics: ProfileStatistics;
  achievements: ProfileAchievement[];
  unlockedAchievementCount: number;
  totalAchievementCount: number;
  recentActivity: ProfileActivity[];
  recentGames: ProfileGame[];
  learning: ProfileLearningSummary;
  leaderboard: LeaderboardPositionSummary | null;
}

interface RawProfileUser {
  id: string;
  username: string;
  createdAt: Date;
  profile: {
    displayName: string;
    bio: string | null;
    countryCode: string | null;
    avatarUrl: string | null;
  } | null;
  settings: {
    profileVisibility: ProfileVisibility;
    gameVisibility: GameVisibility;
  } | null;
  statistics: {
    totalXp: number;
    currentStreak: number;
    longestStreak: number;
    puzzleRating: number;
    puzzlePeakRating: number;
    puzzlesSolved: number;
    puzzlesAttempted: number;
    lessonsCompleted: number;
    gamesPlayed: number;
    gamesWon: number;
    gamesDrawn: number;
    gamesLost: number;
    minutesStudied: number;
  } | null;
}

function mapUser(row: RawProfileUser): ProfilePageData["user"] {
  return {
    id: row.id,
    username: row.username,
    displayName: row.profile?.displayName?.trim() || row.username,
    bio: row.profile?.bio ?? null,
    countryCode: row.profile?.countryCode ?? null,
    avatarUrl: row.profile?.avatarUrl ?? null,
    joinedAt: row.createdAt.toISOString(),
  };
}

function mapStats(row: RawProfileUser["statistics"]): ProfileStatistics {
  return {
    totalXp: row?.totalXp ?? 0,
    currentStreak: row?.currentStreak ?? 0,
    longestStreak: row?.longestStreak ?? 0,
    puzzleRating: row?.puzzleRating ?? 1200,
    puzzlePeakRating: row?.puzzlePeakRating ?? 1200,
    puzzlesSolved: row?.puzzlesSolved ?? 0,
    puzzlesAttempted: row?.puzzlesAttempted ?? 0,
    lessonsCompleted: row?.lessonsCompleted ?? 0,
    gamesPlayed: row?.gamesPlayed ?? 0,
    gamesWon: row?.gamesWon ?? 0,
    gamesDrawn: row?.gamesDrawn ?? 0,
    gamesLost: row?.gamesLost ?? 0,
    minutesStudied: row?.minutesStudied ?? 0,
  };
}

async function isAcceptedFriend(userA: string, userB: string): Promise<boolean> {
  const link = await prisma.friendship.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: userA, addresseeId: userB },
        { requesterId: userB, addresseeId: userA },
      ],
    },
    select: { id: true },
  });
  return Boolean(link);
}

export async function getProfilePageData(args: {
  username?: string;
  viewerId: string;
}): Promise<ProfilePageData | null> {
  await ensureAchievementCatalog();
  const userSelect = {
    id: true,
    username: true,
    createdAt: true,
    profile: {
      select: {
        displayName: true,
        bio: true,
        countryCode: true,
        avatarUrl: true,
      },
    },
    settings: {
      select: { profileVisibility: true, gameVisibility: true },
    },
    statistics: {
      select: {
        totalXp: true,
        currentStreak: true,
        longestStreak: true,
        puzzleRating: true,
        puzzlePeakRating: true,
        puzzlesSolved: true,
        puzzlesAttempted: true,
        lessonsCompleted: true,
        gamesPlayed: true,
        gamesWon: true,
        gamesDrawn: true,
        gamesLost: true,
        minutesStudied: true,
      },
    },
  } as const;

  const target = args.username
    ? await prisma.user.findFirst({
        where: { username: { equals: args.username, mode: "insensitive" } },
        select: userSelect,
      })
    : await prisma.user.findUnique({
        where: { id: args.viewerId },
        select: userSelect,
      });
  if (!target) return null;

  const viewerIsOwn = target.id === args.viewerId;
  const profileVisibility: ProfileVisibility =
    target.settings?.profileVisibility ?? "PUBLIC";
  const gameVisibility: GameVisibility =
    target.settings?.gameVisibility ?? "PUBLIC";

  let friend = false;
  if (!viewerIsOwn) {
    if (profileVisibility === "PRIVATE") {
      return {
        viewerIsOwn,
        canView: false,
        restrictedReason: "private",
        profileVisibility,
        gameVisibility,
        recentGamesHidden: true,
        user: mapUser(target as RawProfileUser),
        statistics: mapStats(null),
        achievements: [],
        unlockedAchievementCount: 0,
        totalAchievementCount: 0,
        recentActivity: [],
        recentGames: [],
        learning: {
          middlegame: { completed: 0, total: 0 },
          endgame: { completed: 0, total: 0 },
          openingPracticeLines: 0,
          checkmateExercisesSolved: 0,
          styleAssessmentCompleted: false,
        },
        leaderboard: null,
      };
    }
    friend = await isAcceptedFriend(args.viewerId, target.id);
    if (profileVisibility === "FRIENDS" && !friend) {
      return {
        viewerIsOwn,
        canView: false,
        restrictedReason: "friends_only",
        profileVisibility,
        gameVisibility,
        recentGamesHidden: true,
        user: mapUser(target as RawProfileUser),
        statistics: mapStats(null),
        achievements: [],
        unlockedAchievementCount: 0,
        totalAchievementCount: 0,
        recentActivity: [],
        recentGames: [],
        learning: {
          middlegame: { completed: 0, total: 0 },
          endgame: { completed: 0, total: 0 },
          openingPracticeLines: 0,
          checkmateExercisesSolved: 0,
          styleAssessmentCompleted: false,
        },
        leaderboard: null,
      };
    }
  }

  const showGames =
    viewerIsOwn ||
    gameVisibility === "PUBLIC" ||
    (gameVisibility === "FRIENDS" && friend);

  const [
    activeAchievements,
    unlockedRows,
    activityRows,
    games,
    lessonTotals,
    completedLessonRows,
    openingPracticeLines,
    checkmateExercisesSolved,
    styleAssessments,
    leaderboard,
  ] = await Promise.all([
    prisma.achievement.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        category: true,
        icon: true,
      },
    }),
    prisma.userAchievement.findMany({
      where: { userId: target.id },
      select: { achievementId: true, unlockedAt: true },
    }),
    prisma.activityEvent.findMany({
      where: { userId: target.id },
      orderBy: { occurredAt: "desc" },
      take: 12,
      select: {
        id: true,
        type: true,
        module: true,
        result: true,
        sourceLabel: true,
        xpAwarded: true,
        durationSeconds: true,
        occurredAt: true,
      },
    }),
    showGames
      ? prisma.game.findMany({
          where: {
            status: GameStatus.COMPLETED,
            OR: [{ whitePlayerId: target.id }, { blackPlayerId: target.id }],
          },
          orderBy: { endedAt: "desc" },
          take: 6,
          select: {
            id: true,
            whitePlayerId: true,
            whiteName: true,
            blackName: true,
            result: true,
            timeControlBaseSeconds: true,
            timeControlIncrementSeconds: true,
            endedAt: true,
            whitePlayer: {
              select: {
                username: true,
                profile: { select: { displayName: true } },
              },
            },
            blackPlayer: {
              select: {
                username: true,
                profile: { select: { displayName: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
    prisma.trainingLesson.groupBy({
      by: ["module"],
      where: {
        isPublished: true,
        module: { in: [TrainingModule.MIDDLEGAME, TrainingModule.ENDGAME] },
      },
      _count: { _all: true },
    }),
    prisma.lessonProgress.findMany({
      where: { userId: target.id, status: LessonStatus.COMPLETED },
      select: { lesson: { select: { module: true } } },
    }),
    prisma.openingPracticeProgress.count({
      where: { userId: target.id, correct: { gt: 0 } },
    }),
    prisma.activityEvent.findMany({
      where: {
        userId: target.id,
        type: ActivityType.CHECKMATE_EXERCISE,
        result: ActivityResult.SUCCESS,
        qualified: true,
      },
      distinct: ["sourceId"],
      select: { sourceId: true, eventKey: true },
    }),
    prisma.styleAssessmentSession.count({
      where: { userId: target.id, completedAt: { not: null } },
    }),
    getLeaderboardPositionSummary(target.id),
  ]);

  const unlockedMap = new Map(
    unlockedRows.map((row) => [row.achievementId, row.unlockedAt]),
  );
  const achievements: ProfileAchievement[] = activeAchievements
    .filter((row) => viewerIsOwn || unlockedMap.has(row.id))
    .map((row) => ({
      slug: row.slug,
      name: row.name,
      description: row.description,
      category: row.category,
      icon: row.icon,
      unlocked: unlockedMap.has(row.id),
      unlockedAt: unlockedMap.get(row.id)?.toISOString() ?? null,
    }));

  const totals = new Map<TrainingModule, number>();
  for (const row of lessonTotals) totals.set(row.module, row._count._all);
  const completed = new Map<TrainingModule, number>();
  for (const row of completedLessonRows) {
    completed.set(
      row.lesson.module,
      (completed.get(row.lesson.module) ?? 0) + 1,
    );
  }

  const recentGames: ProfileGame[] = games
    .filter((game) => game.result !== null)
    .map((game) => {
      const isWhite = game.whitePlayerId === target.id;
      const color = isWhite ? "white" : "black";
      const outcome: ProfileGame["outcome"] =
        game.result === GameResult.DRAW
          ? "draw"
          : (game.result === GameResult.WHITE_WIN && isWhite) ||
              (game.result === GameResult.BLACK_WIN && !isWhite)
            ? "win"
            : "loss";
      const opponentPlayer = isWhite ? game.blackPlayer : game.whitePlayer;
      const fallbackName = isWhite ? game.blackName : game.whiteName;
      const opponent =
        opponentPlayer?.profile?.displayName?.trim() ||
        opponentPlayer?.username ||
        fallbackName ||
        "Opponent";
      const timeControl = getTimeControlByClock(
        game.timeControlBaseSeconds,
        game.timeControlIncrementSeconds,
      );
      return {
        id: game.id,
        opponent,
        color,
        outcome,
        outcomeLabel:
          outcome === "win" ? "Win" : outcome === "draw" ? "Draw" : "Loss",
        timeControlLabel: timeControl.label,
        endedAt: game.endedAt?.toISOString() ?? null,
      };
    });

  const recentActivity: ProfileActivity[] = activityRows.map((row) => ({
    id: row.id,
    type: row.type as ActivityTypeName,
    module: row.module as ActivityModuleName,
    result: row.result as ActivityResultName,
    typeLabel:
      ACTIVITY_TYPE_LABELS[row.type as ActivityTypeName] ?? row.type,
    moduleLabel:
      ACTIVITY_MODULE_LABELS[row.module as ActivityModuleName] ?? row.module,
    resultLabel:
      ACTIVITY_RESULT_LABELS[row.result as ActivityResultName] ?? row.result,
    sourceLabel: row.sourceLabel,
    xpAwarded: row.xpAwarded,
    durationSeconds: row.durationSeconds,
    occurredAt: row.occurredAt.toISOString(),
  }));

  return {
    viewerIsOwn,
    canView: true,
    restrictedReason: null,
    profileVisibility,
    gameVisibility,
    recentGamesHidden: !showGames,
    user: mapUser(target as RawProfileUser),
    statistics: mapStats(target.statistics),
    achievements,
    unlockedAchievementCount: unlockedRows.length,
    totalAchievementCount: activeAchievements.length,
    recentActivity,
    recentGames,
    learning: {
      middlegame: {
        completed: completed.get(TrainingModule.MIDDLEGAME) ?? 0,
        total: totals.get(TrainingModule.MIDDLEGAME) ?? 0,
      },
      endgame: {
        completed: completed.get(TrainingModule.ENDGAME) ?? 0,
        total: totals.get(TrainingModule.ENDGAME) ?? 0,
      },
      openingPracticeLines,
      checkmateExercisesSolved: checkmateExercisesSolved.filter(
        (row) => row.sourceId && !isManualLessonEvent(row),
      ).length,
      styleAssessmentCompleted: styleAssessments > 0,
    },
    leaderboard,
  };
}

/** Kept for callers that only need the signed-in user's profile header data. */
export async function getProfileOverview(userId: string) {
  const data = await getProfilePageData({ viewerId: userId });
  if (!data) return null;
  return {
    bio: data.user.bio,
    countryCode: data.user.countryCode,
    avatarUrl: data.user.avatarUrl,
    joinedAt: new Date(data.user.joinedAt),
    totalXp: data.statistics.totalXp,
    puzzlesSolved: data.statistics.puzzlesSolved,
    lessonsCompleted: data.statistics.lessonsCompleted,
    gamesPlayed: data.statistics.gamesPlayed,
    unlockedAchievements: data.unlockedAchievementCount,
    totalAchievements: data.totalAchievementCount,
  };
}
