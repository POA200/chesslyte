import { Cpu } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const engineModule: ModuleDefinition = {
  id: "engine",
  name: "Engine",
  summary:
    "Position evaluation and best-move analysis that powers game review and guided practice.",
  status: "available",
  icon: Cpu,
  plannedFeatures: [
    "Position evaluation and best lines",
    "Move-by-move game review",
    "Blunder and mistake detection",
    "Engine-backed hints during practice",
  ],
};

export * from "./types";
export * from "./evaluation";
export * from "./uci";
