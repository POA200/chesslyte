import { Target } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const practiceModule: ModuleDefinition = {
  id: "practice",
  name: "Practice",
  summary:
    "Focused training sessions that mix review, drills, and puzzles around what you need most.",
  status: "planned",
  icon: Target,
  route: "/learn/practice",
  plannedFeatures: [
    "Custom mixed practice sessions",
    "Spaced review of missed concepts",
    "Daily recommended training",
    "Session summaries and accuracy stats",
  ],
};
