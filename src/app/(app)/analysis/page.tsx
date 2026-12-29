import type { Metadata } from "next";
import { AnalysisWorkspace } from "@/components/analysis/analysis-workspace";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = {
  title: "Analysis",
};

export default function AnalysisPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Analysis"
        description="Play moves on the board, load a position or PGN, and study Stockfish's evaluation, best moves, and candidate lines. The engine runs locally in a Web Worker."
      />
      <AnalysisWorkspace />
    </div>
  );
}
