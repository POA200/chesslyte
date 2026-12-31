export type LeaderboardMetric =
  | "dailyXp"
  | "weeklyXp"
  | "monthlyXp"
  | "totalXp"
  | "dailyStreak"
  | "puzzlesSolved"
  | "puzzleRating"
  | "trainingTime"
  | "multiplayerWins";

export interface LeaderboardMetricDefinition {
  id: LeaderboardMetric;
  label: string;
  shortLabel: string;
  description: string;
  timeframe: "daily" | "weekly" | "monthly" | "all-time";
  unit: "xp" | "days" | "puzzles" | "rating" | "minutes" | "wins";
}

export const LEADERBOARD_METRICS: readonly LeaderboardMetricDefinition[] = [
  {
    id: "dailyXp",
    label: "Daily XP",
    shortLabel: "Daily",
    description: "Training XP earned since midnight UTC today.",
    timeframe: "daily",
    unit: "xp",
  },
  {
    id: "weeklyXp",
    label: "Weekly XP",
    shortLabel: "Weekly",
    description: "Training XP earned since Monday UTC.",
    timeframe: "weekly",
    unit: "xp",
  },
  {
    id: "monthlyXp",
    label: "Monthly XP",
    shortLabel: "Monthly",
    description: "Training XP earned since the start of the month UTC.",
    timeframe: "monthly",
    unit: "xp",
  },
  {
    id: "totalXp",
    label: "Total training XP",
    shortLabel: "All-time",
    description: "All verified training XP earned on Chesslyte.",
    timeframe: "all-time",
    unit: "xp",
  },
  {
    id: "dailyStreak",
    label: "Current daily streak",
    shortLabel: "Streak",
    description:
      "Consecutive qualifying training days in the player's configured timezone.",
    timeframe: "all-time",
    unit: "days",
  },
  {
    id: "puzzlesSolved",
    label: "Puzzles solved",
    shortLabel: "Puzzles",
    description: "Unique puzzles solved across every Puzzle Academy mode.",
    timeframe: "all-time",
    unit: "puzzles",
  },
  {
    id: "puzzleRating",
    label: "Puzzle rating",
    shortLabel: "Puzzle rating",
    description:
      "Chesslyte puzzle practice rating only — not an official chess rating.",
    timeframe: "all-time",
    unit: "rating",
  },
  {
    id: "trainingTime",
    label: "Total training time",
    shortLabel: "Time",
    description: "Recorded training minutes from qualifying activity.",
    timeframe: "all-time",
    unit: "minutes",
  },
  {
    id: "multiplayerWins",
    label: "Multiplayer wins",
    shortLabel: "Wins",
    description: "Wins in completed private multiplayer games.",
    timeframe: "all-time",
    unit: "wins",
  },
] as const;

export const DEFAULT_LEADERBOARD_METRIC: LeaderboardMetric = "weeklyXp";

export const LEADERBOARD_PAGE_SIZE = 20;

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  score: number;
  isCurrentUser: boolean;
}

export interface LeaderboardCurrentUser {
  rank: number;
  score: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface LeaderboardResult {
  metric: LeaderboardMetric;
  definition: LeaderboardMetricDefinition;
  entries: LeaderboardEntry[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  totalRankedUsers: number;
  query: string;
  currentUser: LeaderboardCurrentUser | null;
}

export function isLeaderboardMetric(value: unknown): value is LeaderboardMetric {
  return LEADERBOARD_METRICS.some((metric) => metric.id === value);
}

export function leaderboardMetricDefinition(
  metric: LeaderboardMetric,
): LeaderboardMetricDefinition {
  return (
    LEADERBOARD_METRICS.find((item) => item.id === metric) ??
    LEADERBOARD_METRICS[0]
  );
}

export function formatLeaderboardScore(
  metric: LeaderboardMetric,
  score: number,
): string {
  const definition = leaderboardMetricDefinition(metric);
  switch (definition.unit) {
    case "minutes":
      return `${score.toLocaleString()} min`;
    case "days":
      return `${score.toLocaleString()} ${score === 1 ? "day" : "days"}`;
    case "xp":
      return `${score.toLocaleString()} XP`;
    case "puzzles":
      return `${score.toLocaleString()} solved`;
    case "wins":
      return `${score.toLocaleString()} ${score === 1 ? "win" : "wins"}`;
    default:
      return score.toLocaleString();
  }
}
