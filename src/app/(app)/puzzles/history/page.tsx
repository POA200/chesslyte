import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  History,
  LineChart,
  RotateCcw,
  Timer,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PuzzlesNav } from "@/components/puzzles/puzzles-nav";
import { PUZZLE_MODE_DB_LABELS } from "@/modules/puzzles/types";
import { getPuzzleHistoryData } from "@/server/db/queries/puzzles";
import { requireUser } from "@/server/auth/session";
import type { PuzzleMode } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Puzzle History",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "—";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes > 0 ? `${minutes}m ${rest}s` : `${rest}s`;
}

const MODE_FILTERS: Array<{ value: PuzzleMode | "all"; label: string }> = [
  { value: "all", label: "All modes" },
  ...(Object.entries(PUZZLE_MODE_DB_LABELS) as [PuzzleMode, string][]).map(
    ([value, label]) => ({ value, label }),
  ),
];

export default async function PuzzleHistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const rawResult = firstParam(params.result);
  const result =
    rawResult === "solved" || rawResult === "failed" ? rawResult : "all";
  const rawMode = firstParam(params.mode);
  const mode: PuzzleMode | "all" =
    rawMode && rawMode in PUZZLE_MODE_DB_LABELS
      ? (rawMode as PuzzleMode)
      : "all";

  const data = await getPuzzleHistoryData(user.id, {
    result,
    mode,
    limit: 100,
  });

  const hrefFor = (
    nextResult: "all" | "solved" | "failed",
    nextMode: PuzzleMode | "all",
  ) => {
    const search = new URLSearchParams();
    if (nextResult !== "all") search.set("result", nextResult);
    if (nextMode !== "all") search.set("mode", nextMode);
    const query = search.toString();
    return `/puzzles/history${query ? `?${query}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Puzzle history"
        description="Every solved and failed attempt, Puzzle Rush and Survival session score, and rating change stored for your account."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/puzzles/rating">
              <LineChart className="size-4" aria-hidden="true" />
              Rating graph
            </Link>
          </Button>
        }
      />
      <PuzzlesNav />

      <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-muted-foreground">
            Result
          </span>
          {(
            [
              ["all", "All"],
              ["solved", "Solved"],
              ["failed", "Failed"],
            ] as const
          ).map(([value, label]) => (
            <Link
              key={value}
              href={hrefFor(value, mode)}
              aria-current={result === value ? "page" : undefined}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                result === value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-muted-foreground">
            Mode
          </span>
          {MODE_FILTERS.map((item) => (
            <Link
              key={item.value}
              href={hrefFor(result, item.value)}
              aria-current={mode === item.value ? "page" : undefined}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                mode === item.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-5 text-primary" aria-hidden="true" />
            Attempts
            <span className="text-sm font-normal text-muted-foreground">
              ({data.total.toLocaleString()})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.attempts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-10 text-center">
              <p className="text-sm font-medium">No puzzle attempts match</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try clearing the filters or solve your first puzzle.
              </p>
              <Button asChild size="sm" className="mt-3">
                <Link href="/puzzles/train?mode=rated">Start puzzles</Link>
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Puzzle</th>
                    <th className="px-3 py-2 font-medium">Mode</th>
                    <th className="px-3 py-2 font-medium">Result</th>
                    <th className="px-3 py-2 font-medium">Time</th>
                    <th className="px-3 py-2 font-medium">Hints</th>
                    <th className="px-3 py-2 font-medium">Rating</th>
                    <th className="px-3 py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.attempts.map((attempt) => (
                    <tr key={attempt.id} className="bg-background">
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                        {formatDateTime(attempt.attemptedAt)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">
                          #{attempt.externalId ?? attempt.puzzleId.slice(0, 8)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {attempt.puzzleRating} · {attempt.themeLabels.slice(0, 2).join(", ")}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant="secondary" className="font-normal">
                          {PUZZLE_MODE_DB_LABELS[attempt.mode]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 text-xs font-medium",
                            attempt.solved ? "text-primary" : "text-destructive",
                          )}
                        >
                          {attempt.solved ? (
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          ) : (
                            <RotateCcw className="size-3.5" aria-hidden="true" />
                          )}
                          {attempt.solved ? "Solved" : "Failed"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">
                        {formatDuration(attempt.timeSpentSeconds)}
                      </td>
                      <td className="px-3 py-2 text-xs tabular-nums">
                        {attempt.hintsUsed}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">
                        {attempt.rated && attempt.ratingDelta !== null ? (
                          <span
                            className={
                              attempt.ratingDelta > 0
                                ? "font-medium text-primary"
                                : "font-medium text-destructive"
                            }
                          >
                            {attempt.ratingDelta > 0 ? "+" : ""}
                            {attempt.ratingDelta} → {attempt.ratingAfter}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Unrated</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Link
                          href={`/puzzles/train?mode=casual&puzzleId=${attempt.puzzleId}`}
                          className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                        >
                          Practice again
                        </Link>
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
            <Timer className="size-5 text-primary" aria-hidden="true" />
            Puzzle Rush &amp; Survival sessions
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.sessions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
              No timed sessions yet. Start Puzzle Rush or Survival to record a
              scored session.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {data.sessions.map((session) => {
                const accuracy =
                  session.attempted > 0
                    ? Math.round((session.solved / session.attempted) * 100)
                    : 0;
                return (
                  <div
                    key={session.id}
                    className="rounded-xl border border-border bg-background p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="secondary" className="font-normal">
                        {PUZZLE_MODE_DB_LABELS[session.mode]}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(session.startedAt)}
                      </span>
                    </div>
                    <p className="mt-2 text-2xl font-semibold tabular-nums">
                      Score {session.score}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        Solved {session.solved}/{session.attempted} ({accuracy}%)
                      </span>
                      <span>Best streak {session.bestStreak}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" aria-hidden="true" />
                        {formatDuration(session.durationSeconds)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
