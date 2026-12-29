import { TriangleAlert } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const trapsModule: ModuleDefinition = {
  id: "traps",
  name: "Opening Traps",
  summary:
    "Learn verified practical opening traps, practise the tactical punishment, and defend against the trap with interactive training modes.",
  status: "available",
  icon: TriangleAlert,
  route: "/learn/traps",
  plannedFeatures: [
    "Verified trap lines with exact PGN and explanations",
    "Critical mistake, punishment, and defensive continuation",
    "Learn, Practice, and Defense training modes",
    "Progress tracking for every trap mode",
  ],
};
