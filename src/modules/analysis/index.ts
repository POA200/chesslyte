import { LineChart } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const analysisModule: ModuleDefinition = {
  id: "analysis",
  name: "Analysis",
  summary:
    "Review positions and games move by move with Stockfish running locally in your browser, candidate lines, and engine-backed review annotations.",
  status: "available",
  icon: LineChart,
  route: "/analysis",
  plannedFeatures: [
    "Interactive board analysis",
    "Engine evaluation and best lines",
    "Import and review your games",
    "Annotated turning points",
  ],
};

export * from "./openings";
export * from "./review";
export * from "./tree";
