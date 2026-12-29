import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { AcademyNav } from "@/components/academy/academy-nav";
import { AcademyLanding } from "@/components/academy/academy-landing";
import { getAcademyLandingData } from "@/server/db/queries/academy";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Endgame Academy",
};

export default async function EndgamesPage() {
  const user = await requireUser();
  const data = await getAcademyLandingData("endgame", user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Endgame Academy"
        description="Master king-and-pawn geometry, rook endings, minor-piece and queen endgames, and fundamental checkmates. Every drill starts from a validated position and is played against Stockfish."
      />
      <AcademyNav />
      <AcademyLanding data={data} />
    </div>
  );
}
