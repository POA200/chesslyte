import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { StylesNav } from "@/components/styles/styles-nav";
import { StylesLanding } from "@/components/styles/styles-landing";
import { getStylesLandingData } from "@/server/db/queries/styles";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Chess Styles Academy",
};

export default async function ChessStylesPage() {
  const user = await requireUser();
  const data = await getStylesLandingData(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Chess Styles Academy"
        description="Study aggressive, positional, tactical, defensive, dynamic, and endgame-oriented play. Compare alternative moves, follow annotated examples and historical games with genuine Stockfish evaluation, and optionally assess your own playing tendencies."
      />
      <StylesNav />
      <StylesLanding data={data} />
    </div>
  );
}
