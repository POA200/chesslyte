import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { CheckmateNav } from "@/components/checkmate/checkmate-nav";
import { CheckmateLanding } from "@/components/checkmate/checkmate-landing";
import { getCheckmateAcademyData } from "@/server/db/queries/checkmate";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Checkmate Academy",
};

export default async function CheckmatePatternsPage() {
  const user = await requireUser();
  const data = await getCheckmateAcademyData(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Checkmate Academy"
        description="Learn verified mating patterns from the essential king-and-queen finish to advanced king hunts. Study each pattern move by move, understand why the defense fails, then prove recognition and calculation in practice."
      />
      <CheckmateNav />
      <CheckmateLanding data={data} />
    </div>
  );
}
