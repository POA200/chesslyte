import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ClipboardCheck, UserRoundCheck } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StylesNav } from "@/components/styles/styles-nav";
import { StyleProfileView } from "@/components/styles/style-profile-view";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getStyleProfilePageData } from "@/server/db/queries/styles";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "My Style Profile",
};

export default async function StyleProfilePage() {
  const user = await requireUser();
  const data = await getStyleProfilePageData(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Style Profile"
        description="Your playing-tendency results are computed from the real answer choices recorded in your completed assessment sessions. They describe tendencies suggested by those positions, not permanent labels."
      />
      <StylesNav />
      {data.profile ? (
        <StyleProfileView
          profile={data.profile}
          completedAt={data.completedAt}
          completedSessions={data.completedSessions}
        />
      ) : (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserRoundCheck className="size-5 text-primary" aria-hidden="true" />
              No completed assessment yet
            </CardTitle>
            <CardDescription>
              The style assessment is optional. Complete the practical positions
              to see your playing tendencies, or explore the style lessons
              directly without taking it.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/learn/chess-styles/assessment">
                <ClipboardCheck className="size-3.5" aria-hidden="true" />
                Start the assessment
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/learn/chess-styles">Browse styles</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
