import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Analysis",
};

export default function AnalysisPage() {
  return (
    <ModulePage
      module={moduleRegistry.analysis}
      backHref="/dashboard"
      backLabel="Dashboard"
    />
  );
}
