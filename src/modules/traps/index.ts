import { TriangleAlert } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const trapsModule: ModuleDefinition = {
  id: "traps",
  name: "Opening Traps",
  summary:
    "Learn the classic traps and how to avoid them, with clear explanations of why they work.",
  status: "planned",
  icon: TriangleAlert,
  route: "/learn/traps",
  plannedFeatures: [
    "Classic opening traps with move explanations",
    "Defensive refutations and safe alternatives",
    "Spot-the-trap recognition drills",
    "Trap-based puzzle practice",
  ],
};
