import { Crown } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export * from "./types";
export * from "./content-parse";
export * from "./practice";
export * from "./builders";
export * from "./solutions";

export const checkmatePatternsModule: ModuleDefinition = {
  id: "checkmate-patterns",
  name: "Checkmate Patterns",
  summary:
    "Study verified mating patterns and train recognition and calculation in the Checkmate Academy.",
  status: "available",
  icon: Crown,
  route: "/learn/checkmate-patterns",
  plannedFeatures: [
    "Beginner, intermediate, and advanced checkmate patterns",
    "Verified move-by-move interactive demonstrations",
    "Pattern recognition and mating-move practice",
    "Accuracy and mastery tracking",
  ],
};
