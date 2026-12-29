import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { AcademyNav } from "@/components/academy/academy-nav";
import { AcademyProgressOverview } from "@/components/academy/academy-progress-overview";
import { getAcademyProgressOverview } from "@/server/db/queries/academy";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Learning Progress",
};

export default async function LearningProgressPage() {
  const user = await requireUser();
  const overview = await getAcademyProgressOverview(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My learning progress"
        description="Track lesson completion, mastery, accuracy, and recent practice across the Middlegame and Endgame Academies."
      />
      <AcademyNav />
      <AcademyProgressOverview overview={overview} />
    </div>
  );
}
