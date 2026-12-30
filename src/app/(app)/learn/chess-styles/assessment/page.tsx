import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { StylesNav } from "@/components/styles/styles-nav";
import { StyleAssessmentWorkspace } from "@/components/styles/style-assessment-workspace";
import { getStyleAssessmentPageData } from "@/server/db/queries/styles";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Style Assessment",
};

export default async function StyleAssessmentPage() {
  const user = await requireUser();
  const data = await getStyleAssessmentPageData(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Playing Tendencies Assessment"
        description="An optional practical assessment. Study real positions and choose the moves or plans you would naturally consider. Your recorded answers produce a playing-tendency profile for training ideas — not a fixed label or a judgment about your personality."
      />
      <StylesNav />
      <StyleAssessmentWorkspace data={data} />
    </div>
  );
}
