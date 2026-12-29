import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { OpeningsNav } from "@/components/openings/openings-nav";
import { TrapLibrary } from "@/components/traps/trap-library";
import { listTrapsLibrary } from "@/server/db/queries/openings";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Opening Traps",
};

export default async function OpeningTrapsPage() {
  const user = await requireUser();
  const items = await listTrapsLibrary(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opening trap library"
        description="Verified practical traps with exact PGN, the critical mistake, the tactical punishment, a defensive continuation, and interactive Learn, Practice, and Defense training modes."
      />
      <OpeningsNav />
      <TrapLibrary items={items} />
    </div>
  );
}
