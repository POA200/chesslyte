import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Opening Traps",
};

export default function OpeningTrapsPage() {
  return (
    <ModulePage
      module={moduleRegistry.traps}
      backHref="/learn"
      backLabel="Learning hub"
    />
  );
}
