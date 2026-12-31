import { Trophy } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const leaderboardsModule: ModuleDefinition = {
  id: "leaderboards",
  name: "Leaderboard",
  summary:
    "See where you stand across daily and weekly XP, streaks, puzzles, puzzle rating, training time, and multiplayer wins.",
  status: "available",
  icon: Trophy,
  route: "/leaderboard",
  plannedFeatures: [
    "Global rankings by category",
    "Daily, weekly, monthly, and all-time boards",
    "Username search and current-user rank",
    "Puzzle rating kept separate from chess ratings",
  ],
};
