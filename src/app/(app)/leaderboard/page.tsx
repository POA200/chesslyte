import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Info,
  Search,
  Trophy,
  UserRound,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  LEADERBOARD_METRICS,
  formatLeaderboardScore,
  isLeaderboardMetric,
  leaderboardMetricDefinition,
  type LeaderboardMetric,
} from "@/modules/leaderboards/types";
import { requireUser } from "@/server/auth/session";
import { getLeaderboard } from "@/server/leaderboards/queries";

export const metadata: Metadata = {
  title: "Leaderboard",
};

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function buildLeaderboardHref(args: {
  metric: LeaderboardMetric;
  page?: number;
  q?: string;
}): string {
  const params = new URLSearchParams();
  params.set("metric", args.metric);
  if (args.page && args.page > 1) params.set("page", String(args.page));
  if (args.q) params.set("q", args.q);
  return `/leaderboard?${params.toString()}`;
}

function rankBadgeClass(rank: number): string {
  if (rank === 1) return "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200";
  if (rank === 2) return "border-slate-400/50 bg-slate-400/15 text-slate-700 dark:text-slate-200";
  if (rank === 3) return "border-orange-500/40 bg-orange-500/15 text-orange-800 dark:text-orange-200";
  return "border-border bg-muted/50 text-muted-foreground";
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const metricParam = firstParam(params.metric);
  const metric: LeaderboardMetric = isLeaderboardMetric(metricParam)
    ? metricParam
    : "weeklyXp";
  const page = Math.max(1, Number.parseInt(firstParam(params.page) || "1", 10) || 1);
  const query = firstParam(params.q).trim().slice(0, 40);
  const result = await getLeaderboard({
    metric,
    page,
    search: query,
    userId: user.id,
  });
  const definition = leaderboardMetricDefinition(metric);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leaderboard"
        description="Global rankings built directly from verified training activity, puzzle results, and completed games. Puzzle rating is Chesslyte's practice rating, not an official chess rating."
      />

      <Card className="shadow-none">
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Trophy className="size-4 text-primary" aria-hidden="true" />
              {definition.label}
            </CardTitle>
            <Badge variant="outline" className="capitalize">
              {definition.timeframe}
            </Badge>
          </div>
          <CardDescription>{definition.description}</CardDescription>
          <nav
            aria-label="Leaderboard categories"
            className="flex flex-wrap gap-1.5"
          >
            {LEADERBOARD_METRICS.map((item) => {
              const active = item.id === metric;
              return (
                <Link
                  key={item.id}
                  href={buildLeaderboardHref({ metric: item.id, q: query })}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-primary/50 bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            method="get"
            action="/leaderboard"
            role="search"
            className="flex flex-wrap items-center gap-2"
          >
            <input type="hidden" name="metric" value={metric} />
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                name="q"
                defaultValue={query}
                placeholder="Search username"
                aria-label="Search leaderboard by username"
                maxLength={40}
                className="h-9 pl-8"
              />
            </div>
            <Button type="submit" size="sm" className="h-9">
              Search
            </Button>
            {query ? (
              <Button asChild variant="ghost" size="sm" className="h-9">
                <Link href={buildLeaderboardHref({ metric })}>Clear</Link>
              </Button>
            ) : null}
          </form>

          {result.currentUser ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5 text-sm">
              <p className="flex flex-wrap items-center gap-2">
                <UserRound className="size-4 text-primary" aria-hidden="true" />
                <span className="font-medium">Your position</span>
                <span className="font-mono tabular-nums">
                  #{result.currentUser.rank}
                </span>
                <span className="text-muted-foreground">
                  of {result.totalRankedUsers.toLocaleString()} ranked players
                </span>
              </p>
              <span className="font-medium tabular-nums">
                {formatLeaderboardScore(metric, result.currentUser.score)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground">
              <Info className="size-4" aria-hidden="true" />
              {metric === "puzzleRating"
                ? "No ranked puzzle rating yet. Solve puzzles to appear on this board."
                : "You do not have a ranked score in this category yet. Complete a qualifying activity to enter the board."}
            </div>
          )}

          {result.entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              {query
                ? `No players match “${query}” on this leaderboard.`
                : "No ranked players yet. Be the first to record qualifying training."}
            </div>
          ) : (
            <ol className="space-y-1.5" aria-label={`${definition.label} rankings`}>
              {result.entries.map((entry) => (
                <li
                  key={entry.userId}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-3 py-2.5",
                    entry.isCurrentUser
                      ? "border-primary/40 bg-primary/5"
                      : "border-border/70",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-semibold tabular-nums",
                      rankBadgeClass(entry.rank),
                    )}
                  >
                    {entry.rank}
                  </span>
                  <Avatar className="size-8 shrink-0">
                    {entry.avatarUrl ? (
                      <AvatarImage src={entry.avatarUrl} alt="" />
                    ) : null}
                    <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                      {getInitials(entry.displayName)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/profile/${entry.username}`}
                      className="block truncate text-sm font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {entry.displayName}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      @{entry.username}
                      {entry.isCurrentUser ? " · You" : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums">
                      {formatLeaderboardScore(metric, entry.score)}
                    </p>
                    {entry.rank <= 3 ? (
                      <Crown className="ml-auto mt-0.5 size-3 text-amber-500" aria-hidden="true" />
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}

          {result.totalPages > 1 ? (
            <nav
              aria-label="Leaderboard pages"
              className="flex items-center justify-between gap-2 pt-1 text-sm"
            >
              <Button
                asChild={result.page > 1}
                variant="outline"
                size="sm"
                disabled={result.page <= 1}
                className="h-8"
              >
                {result.page > 1 ? (
                  <Link
                    href={buildLeaderboardHref({
                      metric,
                      page: result.page - 1,
                      q: query,
                    })}
                  >
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    Previous
                  </Link>
                ) : (
                  <span>
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    Previous
                  </span>
                )}
              </Button>
              <span className="text-xs text-muted-foreground">
                Page {result.page} of {result.totalPages} ·{" "}
                {result.total.toLocaleString()} ranked
              </span>
              <Button
                asChild={result.page < result.totalPages}
                variant="outline"
                size="sm"
                disabled={result.page >= result.totalPages}
                className="h-8"
              >
                {result.page < result.totalPages ? (
                  <Link
                    href={buildLeaderboardHref({
                      metric,
                      page: result.page + 1,
                      q: query,
                    })}
                  >
                    Next
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <span>
                    Next
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </span>
                )}
              </Button>
            </nav>
          ) : null}
        </CardContent>
      </Card>

      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Rankings are calculated on the server from database records. XP is
        awarded once per qualifying activity (or once per day where noted), so
        repeating trivial actions cannot inflate leaderboard scores. Puzzle
        rating and multiplayer game results are kept separate.
      </p>
    </div>
  );
}
