import { LineChart } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const analysisModule: ModuleDefinition = {
  id: "analysis",
  name: "Analysis",
  summary:
    "Review your games move by move with engine support and clear explanations of the turning points.",
  status: "planned",
  icon: LineChart,
  route: "/analysis",
  plannedFeatures: [
    "Interactive board analysis",
    "Engine evaluation and best lines",
    "Import and review your games",
    "Annotated turning points",
  ],
};
