import { Settings } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const settingsModule: ModuleDefinition = {
  id: "settings",
  name: "Settings",
  summary:
    "Manage your profile, account security, study preferences, and appearance.",
  status: "available",
  icon: Settings,
  route: "/settings",
  plannedFeatures: [
    "Profile details and bio",
    "Password management",
    "Board and study preferences",
    "Light and dark appearance",
  ],
};
