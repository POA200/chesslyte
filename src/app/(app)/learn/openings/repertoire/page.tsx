import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { OpeningsNav } from "@/components/openings/openings-nav";
import { RepertoireManager } from "@/components/openings/repertoire-manager";
import { listOpeningsSimple, listRepertoires } from "@/server/db/queries/openings";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "My Repertoire",
};

export default async function RepertoirePage() {
  const user = await requireUser();
  const [repertoires, openings] = await Promise.all([
    listRepertoires(user.id),
    listOpeningsSimple(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My repertoire"
        description="Build personal White and Black repertoires, paste your own PGN lines, and train them with spaced repetition."
      />
      <OpeningsNav />
      <RepertoireManager repertoires={repertoires} openings={openings} />
    </div>
  );
}
