import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Endgames",
};

export default function EndgamesPage() {
  return (
    <ModulePage
      module={moduleRegistry.endgame}
      backHref="/learn"
      backLabel="Learning hub"
    />
  );
}
