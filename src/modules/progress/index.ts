import { ChartNoAxesColumnIncreasing } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const progressModule: ModuleDefinition = {
  id: "progress",
  name: "Progress",
  summary:
    "Track study time, streaks, XP, accuracy, and activity from one centralized activity service across every learning module.",
  status: "available",
  icon: ChartNoAxesColumnIncreasing,
  route: "/progress",
  plannedFeatures: [
    "Centralized activity tracking across modules",
    "Daily streaks with timezone-aware day boundaries",
    "Training XP and achievements",
    "Activity, accuracy, and completion charts",
  ],
};
