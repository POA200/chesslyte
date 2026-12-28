import { Cpu } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export interface EngineEvaluation {
  depth: number;
  /** Score from White's perspective in centipawns. */
  scoreCentipawns: number;
  /** Number of moves to mate, when a forced mate is found. */
  mateIn?: number;
  bestLine: readonly string[];
}

export const engineModule: ModuleDefinition = {
  id: "engine",
  name: "Engine",
  summary:
    "Position evaluation and best-move analysis that powers game review and guided practice.",
  status: "planned",
  icon: Cpu,
  plannedFeatures: [
    "Position evaluation and best lines",
    "Move-by-move game review",
    "Blunder and mistake detection",
    "Engine-backed hints during practice",
  ],
};
