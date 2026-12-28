import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Chess Styles",
};

export default function ChessStylesPage() {
  return (
    <ModulePage
      module={moduleRegistry.chessStyles}
      backHref="/learn"
      backLabel="Learning hub"
    />
  );
}
