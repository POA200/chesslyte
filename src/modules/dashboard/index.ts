import { LayoutDashboard } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const dashboardModule: ModuleDefinition = {
  id: "dashboard",
  name: "Dashboard",
  summary:
    "Your daily home base: study goals, streak, progress, and shortcuts into every part of Chesslyte.",
  status: "available",
  icon: LayoutDashboard,
  route: "/dashboard",
  plannedFeatures: [
    "Daily study goal and streak overview",
    "Continue learning shortcuts",
    "Progress summaries across modules",
    "Recent games and puzzle activity",
  ],
};
