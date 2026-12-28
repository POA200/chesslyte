import { ChartNoAxesColumnIncreasing } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const progressModule: ModuleDefinition = {
  id: "progress",
  name: "Progress",
  summary:
    "Track study time, streaks, and activity so you can see your habit and skill growth over time.",
  status: "in-development",
  icon: ChartNoAxesColumnIncreasing,
  plannedFeatures: [
    "Daily activity and streak history",
    "Weekly study summaries",
    "Skill breakdown across modules",
    "Personal goals and milestones",
  ],
};
