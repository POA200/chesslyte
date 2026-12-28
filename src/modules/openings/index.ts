import { BookOpen } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const openingsModule: ModuleDefinition = {
  id: "openings",
  name: "Openings",
  summary:
    "Structured opening courses that teach the ideas behind the moves, not just memorised lines.",
  status: "planned",
  icon: BookOpen,
  route: "/learn/openings",
  plannedFeatures: [
    "Guided opening courses by color and level",
    "Interactive move-by-move drills",
    "Key ideas, plans, and typical positions",
    "Progress tracking for every opening",
  ],
};
