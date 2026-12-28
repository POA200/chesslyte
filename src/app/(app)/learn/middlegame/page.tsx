import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Middlegame",
};

export default function MiddlegamePage() {
  return (
    <ModulePage
      module={moduleRegistry.middlegame}
      backHref="/learn"
      backLabel="Learning hub"
    />
  );
}
