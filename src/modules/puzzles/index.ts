import { Puzzle } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const puzzlesModule: ModuleDefinition = {
  id: "puzzles",
  name: "Puzzles",
  summary:
    "Tactics training built around pattern recognition, accuracy, and steady improvement.",
  status: "planned",
  icon: Puzzle,
  route: "/puzzles",
  plannedFeatures: [
    "Rated tactics puzzles",
    "Thematic puzzle sets",
    "Attempt history and accuracy stats",
    "Puzzle rating progression",
  ],
};
