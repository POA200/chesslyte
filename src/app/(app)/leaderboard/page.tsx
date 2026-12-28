import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Leaderboard",
};

export default function LeaderboardPage() {
  return (
    <ModulePage
      module={moduleRegistry.leaderboards}
      backHref="/dashboard"
      backLabel="Dashboard"
    />
  );
}
