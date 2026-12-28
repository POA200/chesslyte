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

export const achievements: readonly AchievementSeed[] = [
  {
    slug: "welcome-aboard",
    name: "Welcome Aboard",
    description: "Set your display name and add a short bio to your profile.",
    category: "MILESTONE",
    icon: "badge-check",
    xpReward: 10,
    sortOrder: 10,
  },
  {
    slug: "first-steps",
    name: "First Steps",
    description: "Complete your first Chesslyte lesson.",
    category: "LEARNING",
    icon: "book-open",
    xpReward: 20,
    sortOrder: 20,
  },
  {
    slug: "opening-explorer",
    name: "Opening Explorer",
    description: "Finish an opening lesson and its practice line.",
    category: "LEARNING",
    icon: "library",
    xpReward: 40,
    sortOrder: 30,
  },
  {
    slug: "tacticians-spark",
    name: "Tactician's Spark",
    description: "Solve your first puzzle.",
    category: "PUZZLES",
    icon: "puzzle",
    xpReward: 20,
    sortOrder: 40,
  },
  {
    slug: "pattern-spotter",
    name: "Pattern Spotter",
    description: "Solve ten puzzles across any training set.",
    category: "PUZZLES",
    icon: "target",
    xpReward: 50,
    sortOrder: 50,
  },
  {
    slug: "opening-move",
    name: "Opening Move",
    description: "Finish your first game on Chesslyte.",
    category: "PLAY",
    icon: "swords",
    xpReward: 30,
    sortOrder: 60,
  },
  {
    slug: "seven-day-rhythm",
    name: "Seven-Day Rhythm",
    description: "Study for seven days in a row.",
    category: "STREAK",
    icon: "flame",
    xpReward: 100,
    sortOrder: 70,
  },
  {
    slug: "habit-builder",
    name: "Habit Builder",
    description: "Study for thirty days in a row.",
    category: "STREAK",
    icon: "calendar-days",
    xpReward: 300,
    sortOrder: 80,
  },
];
