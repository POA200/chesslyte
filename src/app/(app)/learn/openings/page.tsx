import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Openings",
};

export default function OpeningsPage() {
  return (
    <ModulePage
      module={moduleRegistry.openings}
      backHref="/learn"
      backLabel="Learning hub"
    />
  );
}
