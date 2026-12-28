import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Practice",
};

export default function PracticePage() {
  return (
    <ModulePage
      module={moduleRegistry.practice}
      backHref="/learn"
      backLabel="Learning hub"
    />
  );
}
