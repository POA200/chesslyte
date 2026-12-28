import type { LucideIcon } from "lucide-react";

export type ModuleStatus = "available" | "in-development" | "planned";

export interface ModuleDefinition {
  id: string;
  name: string;
  summary: string;
  status: ModuleStatus;
  icon: LucideIcon;
  route?: string;
  plannedFeatures: readonly string[];
}

export const MODULE_STATUS_LABELS: Record<ModuleStatus, string> = {
  available: "Available",
  "in-development": "In development",
  planned: "Planned",
};
