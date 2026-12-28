import { ShieldCheck } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const authModule: ModuleDefinition = {
  id: "authentication",
  name: "Authentication",
  summary:
    "Secure accounts, database-backed sessions, and protected routes for every Chesslyte learner.",
  status: "available",
  icon: ShieldCheck,
  plannedFeatures: [
    "Username or email registration",
    "Argon2id password hashing",
    "Database-backed sessions with HTTP-only cookies",
    "Protected application routes",
  ],
};
