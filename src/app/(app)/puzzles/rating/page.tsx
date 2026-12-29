import type { Metadata } from "next";
import Link from "next/link";
import { Info, LineChart, Play, Trophy } from "lucide-react";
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
import { PuzzlesNav } from "@/components/puzzles/puzzles-nav";
import { RatingChart } from "@/components/puzzles/rating-chart";
import { PUZZLE_RATING_METHOD } from "@/modules/puzzles/rating";
import { PUZZLE_MODE_DB_LABELS } from "@/modules/puzzles/types";
import { getPuzzleRatingData } from "@/server/db/queries/puzzles";
import { requireUser } from "@/server/auth/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Puzzle Rating",
};

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export default async function PuzzleRatingPage() {
  const user = await requireUser();
  const data = await getPuzzleRatingData(user.id);
  const recent = [...data.history].reverse().slice(0, 30);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Puzzle rating graph"
        description="Track your Elo-style practice rating over rated attempts. This is a training rating only — it is not your official over-the-board or online chess rating."
        actions={
          <Button asChild size="sm">
            <Link href="/puzzles/train?mode=rated">
              <Play className="size-4" aria-hidden="true" />
              Play rated
            </Link>
          </Button>
        }
      />
      <PuzzlesNav />

      <Card className="border-primary/20 bg-primary/5 shadow-none">
        <CardContent className="grid gap-4 py-5 sm:grid-cols-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Current practice rating
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">
              {data.stats.rating}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Peak practice rating
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">
              {data.stats.peakRating}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Rated accuracy
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">
              {data.stats.ratedAccuracy}%
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Rated attempts
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">
              {data.stats.ratedAttempts}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LineChart className="size-5 text-primary" aria-hidden="true" />
            Rating history
          </CardTitle>
          <CardDescription>
            Each point is a rated puzzle attempt where the puzzle was new to your
            rated history.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RatingChart points={data.history} height={250} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Recent rating changes</CardTitle>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
                No rated attempts yet. Solve a rated puzzle to record your first
                rating change.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Date</th>
                      <th className="px-3 py-2 font-medium">Puzzle</th>
                      <th className="px-3 py-2 font-medium">Puzzle rating</th>
                      <th className="px-3 py-2 font-medium">Change</th>
                      <th className="px-3 py-2 font-medium">Your rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {recent.map((point) => (
                      <tr key={point.id} className="bg-background">
                        <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                          {formatDateTime(point.recordedAt)}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          #{point.puzzleExternalId ?? point.puzzleId?.slice(0, 8) ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-xs tabular-nums">
                          {point.puzzleRating ?? "—"}
                        </td>
                        <td
                          className={cn(
                            "px-3 py-2 text-xs font-medium tabular-nums",
                            point.ratingChange > 0 && "text-primary",
                            point.ratingChange < 0 && "text-destructive",
                          )}
                        >
                          {point.ratingChange > 0 ? "+" : ""}
                          {point.ratingChange}
                        </td>
                        <td className="px-3 py-2 text-xs font-medium tabular-nums">
                          {point.rating}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Info className="size-5 text-primary" aria-hidden="true" />
              How puzzle rating works
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>{PUZZLE_RATING_METHOD}</p>
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <p className="font-medium text-foreground">Important distinction</p>
              <p className="mt-1">
                This number measures your performance solving Chesslyte’s rated
                puzzle set. It is separate from any over-the-board federation
                rating or online chess rating on other platforms.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["RATED", "CASUAL", "RUSH", "SURVIVAL"] as const).map((mode) => (
                <Badge
                  key={mode}
                  variant={mode === "RATED" ? "default" : "outline"}
                >
                  {PUZZLE_MODE_DB_LABELS[mode]}
                  {mode === "RATED" ? " · changes rating" : " · unrated"}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/puzzles/history">View full attempt history</Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/puzzles">
            <Trophy className="size-4" aria-hidden="true" />
            Back to puzzle dashboard
          </Link>
        </Button>
      </div>
    </div>
  );
}
