import type { Metadata } from "next";
import Link from "next/link";
import { Play } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { AcademyNav } from "@/components/academy/academy-nav";
import { AcademyPracticeQueue } from "@/components/academy/academy-practice-queue";
import { academyPracticeHref } from "@/components/academy/links";
import { getAcademyPracticeItems } from "@/server/db/queries/academy";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Endgame Practice",
};

export default async function EndgamePracticePage() {
  const user = await requireUser();
  const items = await getAcademyPracticeItems("endgame", user.id);
  const recommended =
    items.find((item) => !item.progress.completed) ?? items[0] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Endgame practice"
        description="Play validated endgame positions against Stockfish. Each drill has a concrete objective — promote, mate, hold a draw, or survive a technique sequence — with retry, feedback, and mastery tracking."
        actions={
          recommended ? (
            <Button asChild size="sm">
              <Link href={academyPracticeHref("endgame", recommended.slug)}>
                <Play className="size-4" aria-hidden="true" />
                {recommended.progress.attempts > 0
                  ? `Continue: ${recommended.title}`
                  : `Start: ${recommended.title}`}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <AcademyNav />
      <AcademyPracticeQueue items={items} track="endgame" />
    </div>
  );
}
