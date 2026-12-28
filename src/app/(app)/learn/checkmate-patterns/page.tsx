import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Checkmate Patterns",
};

export default function CheckmatePatternsPage() {
  return (
    <ModulePage
      module={moduleRegistry.checkmatePatterns}
      backHref="/learn"
      backLabel="Learning hub"
    />
  );
}
