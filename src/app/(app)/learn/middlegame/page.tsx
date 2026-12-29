import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { AcademyNav } from "@/components/academy/academy-nav";
import { AcademyLanding } from "@/components/academy/academy-landing";
import { getAcademyLandingData } from "@/server/db/queries/academy";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Middlegame Academy",
};

export default async function MiddlegamePage() {
  const user = await requireUser();
  const data = await getAcademyLandingData("middlegame", user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Middlegame Academy"
        description="Build positional and strategic understanding across piece activity, pawn structures, planning, and tactical calculation. Every lesson combines a move-by-move example, a practical exercise, and Stockfish reference analysis."
      />
      <AcademyNav />
      <AcademyLanding data={data} />
    </div>
  );
}
