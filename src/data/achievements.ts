export type AchievementSeedCategory =
  | "LEARNING"
  | "PUZZLES"
  | "PLAY"
  | "STREAK"
  | "MILESTONE";

export interface AchievementSeed {
  slug: string;
  name: string;
  description: string;
  category: AchievementSeedCategory;
  icon: string;
  xpReward: number;
  sortOrder: number;
}

/**
 * Active achievement catalog. Unlock conditions are evaluated on the server
 * (see src/server/progress/achievements.ts) from verified statistics and
 * centralized activity events.
 */
export const achievements: readonly AchievementSeed[] = [
  {
    slug: "first-steps",
    name: "First Steps",
    description: "Complete your first Chesslyte lesson.",
    category: "LEARNING",
    icon: "book-open",
    xpReward: 20,
    sortOrder: 10,
  },
  {
    slug: "first-puzzle",
    name: "First Puzzle",
    description: "Solve your first puzzle.",
    category: "PUZZLES",
    icon: "puzzle",
    xpReward: 20,
    sortOrder: 20,
  },
  {
    slug: "puzzles-10",
    name: "10 Puzzles Solved",
    description: "Solve ten puzzles across any training set.",
    category: "PUZZLES",
    icon: "target",
    xpReward: 50,
    sortOrder: 30,
  },
  {
    slug: "puzzles-100",
    name: "100 Puzzles Solved",
    description: "Solve one hundred puzzles across any training set.",
    category: "PUZZLES",
    icon: "trophy",
    xpReward: 150,
    sortOrder: 40,
  },
  {
    slug: "tactical-thinker",
    name: "Tactical Thinker",
    description: "Solve twenty-five puzzles and sharpen your tactical calculation.",
    category: "PUZZLES",
    icon: "brain",
    xpReward: 75,
    sortOrder: 50,
  },
  {
    slug: "seven-day-streak",
    name: "Seven-Day Streak",
    description: "Complete qualifying training on seven consecutive days.",
    category: "STREAK",
    icon: "flame",
    xpReward: 100,
    sortOrder: 60,
  },
  {
    slug: "thirty-day-streak",
    name: "Thirty-Day Streak",
    description: "Complete qualifying training on thirty consecutive days.",
    category: "STREAK",
    icon: "calendar-days",
    xpReward: 300,
    sortOrder: 70,
  },
  {
    slug: "opening-explorer",
    name: "Opening Explorer",
    description: "Finish an opening guide or complete an opening practice line.",
    category: "LEARNING",
    icon: "library",
    xpReward: 40,
    sortOrder: 80,
  },
  {
    slug: "endgame-specialist",
    name: "Endgame Specialist",
    description: "Complete five Endgame Academy lessons.",
    category: "LEARNING",
    icon: "castle",
    xpReward: 100,
    sortOrder: 90,
  },
  {
    slug: "checkmate-hunter",
    name: "Checkmate Hunter",
    description: "Solve ten checkmate pattern exercises.",
    category: "LEARNING",
    icon: "crown",
    xpReward: 100,
    sortOrder: 100,
  },
  {
    slug: "consistent-learner",
    name: "Consistent Learner",
    description: "Complete ten academy lessons across Chesslyte.",
    category: "LEARNING",
    icon: "graduation-cap",
    xpReward: 100,
    sortOrder: 110,
  },
  {
    slug: "first-multiplayer-win",
    name: "First Multiplayer Win",
    description: "Win your first completed multiplayer game.",
    category: "PLAY",
    icon: "swords",
    xpReward: 50,
    sortOrder: 120,
  },
];
