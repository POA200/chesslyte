import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { CoachPlanView } from "@/components/ai/coach-plan-view";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth/session";
import { getCoachPlan } from "@/server/ai/coach";
import { getAiStatusForUser } from "@/server/ai/settings";

export const metadata: Metadata = {
  title: "Personalized Coach",
};

export default async function CoachPage() {
  const user = await requireUser();
  const [plan, status] = await Promise.all([
    getCoachPlan(user.id),
    getAiStatusForUser(user.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personalized coach"
        description="Training recommendations computed from your real recorded puzzles, lessons, games, and optional style assessment."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/assistant">Assistant</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/settings/ai">AI settings</Link>
            </Button>
          </>
        }
      />
      <CoachPlanView plan={plan} status={status} />
    </div>
  );
}
