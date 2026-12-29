import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { OpeningLibrary } from "@/components/openings/opening-library";
import { OpeningsNav } from "@/components/openings/openings-nav";
import { listOpeningsLibrary } from "@/server/db/queries/openings";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Openings",
};

export default async function OpeningsPage() {
  const user = await requireUser();
  const items = await listOpeningsLibrary(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opening library"
        description="Search and filter 23 curated opening guides plus every named line from the maintained Lichess opening database. Filter by ECO code, family, side, difficulty, style, and popularity, then open any line on an interactive board."
      />
      <OpeningsNav />
      <OpeningLibrary items={items} />
    </div>
  );
}
