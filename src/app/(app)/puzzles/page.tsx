import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Puzzles",
};

export default function PuzzlesPage() {
  return (
    <ModulePage
      module={moduleRegistry.puzzles}
      backHref="/dashboard"
      backLabel="Dashboard"
    />
  );
}
