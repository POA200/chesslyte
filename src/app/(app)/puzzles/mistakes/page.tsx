import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, RotateCcw, Target } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PuzzlesNav } from "@/components/puzzles/puzzles-nav";
import { PUZZLE_DIFFICULTY_LABELS } from "@/modules/puzzles/types";
import { getMistakePuzzles } from "@/server/db/queries/puzzles";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Puzzle Mistake Review",
};

function formatDate(iso: string | null): string {
  if (!iso) return "Never";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

export default async function PuzzleMistakesPage() {
  const user = await requireUser();
  const mistakes = await getMistakePuzzles(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mistake review"
        description="Every puzzle you attempted but have not solved yet stays in this queue. Solve it once and it moves to your previously solved review set."
        actions={
          mistakes.length > 0 ? (
            <Button asChild size="sm">
              <Link href="/puzzles/train?mode=mistake">
                <Target className="size-4" aria-hidden="true" />
                Practice mistakes
              </Link>
            </Button>
          ) : null
        }
      />
      <PuzzlesNav />

      {mistakes.length === 0 ? (
        <Card className="shadow-none">
          <CardContent className="py-8">
            <EmptyState
              icon={CheckCircle2}
              title="No unsolved mistakes"
              description="When you miss a puzzle in rated, casual, or theme practice, it will appear here for review. Solved puzzles move to the Previously solved mode."
              action={
                <Button asChild size="sm">
                  <Link href="/puzzles/train?mode=rated">Solve rated puzzles</Link>
                </Button>
              }
              secondaryAction={
                <Button asChild variant="outline" size="sm">
                  <Link href="/puzzles/train?mode=solved">
                    Review previously solved
                  </Link>
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {mistakes.map((item) => (
            <Card key={item.puzzle.id} className="shadow-none">
              <CardHeader className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {item.puzzle.objective}
                  </CardTitle>
                  <Badge variant="outline">
                    Rating {item.puzzle.rating}
                  </Badge>
                </div>
                <CardDescription>
                  Puzzle #{item.puzzle.externalId ?? item.puzzle.id.slice(0, 8)} ·{" "}
                  {PUZZLE_DIFFICULTY_LABELS[item.puzzle.difficulty]}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-1.5">
                  {item.puzzle.themeLabels.slice(0, 4).map((label) => (
                    <Badge key={label} variant="secondary" className="font-normal">
                      {label}
                    </Badge>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {item.attempts} {item.attempts === 1 ? "attempt" : "attempts"} ·{" "}
                  {item.hintsUsed} {item.hintsUsed === 1 ? "hint" : "hints"} ·
                  Last tried {formatDate(item.lastAttemptedAt)}
                </p>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/puzzles/train?mode=mistake&puzzleId=${item.puzzle.id}`}>
                    <RotateCcw className="size-4" aria-hidden="true" />
                    Review this puzzle
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
