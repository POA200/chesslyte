import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  History,
  LineChart,
  Play,
  Puzzle,
  RotateCcw,
  Target,
  Timer,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DailyActivityChart } from "@/components/puzzles/daily-activity-chart";
import { CustomSessionForm } from "@/components/puzzles/custom-session-form";
import { PuzzleDifficultyPreference } from "@/components/puzzles/puzzle-difficulty-preference";
import { RatingChart } from "@/components/puzzles/rating-chart";
import { PUZZLE_CATEGORY_DEFINITIONS } from "@/modules/puzzles/categories";
import {
  PUZZLE_DIFFICULTY_LABELS,
  PUZZLE_MODE_DB_LABELS,
  type PuzzleDashboardData,
} from "@/modules/puzzles/types";
import type { Difficulty } from "@/generated/prisma/enums";

function formatSeconds(seconds: number | null): string {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}m ${remaining}s`;
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function PuzzleDashboard({
  data,
  difficultyPreference,
}: {
  data: PuzzleDashboardData;
  difficultyPreference: Difficulty;
}) {
  const { stats } = data;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
        <Card className="border-primary/20 bg-primary/5 shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="size-5 text-primary" aria-hidden="true" />
              Puzzle rating
            </CardTitle>
            <CardDescription>
              An Elo-style practice rating based only on your first rated attempt
              at each puzzle. It is not your official over-the-board or online
              chess rating.
            </CardDescription>
            <CardAction>
              <Button asChild size="sm" variant="outline">
                <Link href="/puzzles/train?mode=rated">
                  <Play className="size-4" aria-hidden="true" />
                  Play rated
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
              <div>
                <p className="text-4xl font-semibold tabular-nums">{stats.rating}</p>
                <p className="text-xs text-muted-foreground">Current rating</p>
              </div>
              <div>
                <p className="text-xl font-medium tabular-nums">{stats.peakRating}</p>
                <p className="text-xs text-muted-foreground">Peak rating</p>
              </div>
              <div>
                <p className="text-xl font-medium tabular-nums">
                  {stats.ratedAccuracy}%
                </p>
                <p className="text-xs text-muted-foreground">
                  Rated accuracy ({stats.ratedSolved}/{stats.ratedAttempts})
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-border bg-card/70 p-3">
                <p className="text-xs text-muted-foreground">Puzzles solved</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {stats.uniqueSolved}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card/70 p-3">
                <p className="text-xs text-muted-foreground">Attempts</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {stats.totalAttempts}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card/70 p-3">
                <p className="text-xs text-muted-foreground">Overall accuracy</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {stats.accuracy}%
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card/70 p-3">
                <p className="text-xs text-muted-foreground">Avg solve time</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {formatSeconds(stats.averageSolveTimeSeconds)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="size-5 text-primary" aria-hidden="true" />
              Daily challenge
            </CardTitle>
            <CardDescription>
              One real puzzle selected for today&apos;s date from the database.
              Completing it is recorded in your daily activity.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.dailyPuzzle ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="default">{data.dailyPuzzle.objective}</Badge>
                  <Badge variant="outline">
                    Rating {data.dailyPuzzle.rating}
                  </Badge>
                  <Badge variant="outline">
                    {PUZZLE_DIFFICULTY_LABELS[data.dailyPuzzle.difficulty]}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.dailyPuzzle.themeLabels.slice(0, 4).map((label) => (
                    <Badge key={label} variant="secondary" className="font-normal">
                      {label}
                    </Badge>
                  ))}
                </div>
                <Button asChild className="w-full sm:w-auto">
                  <Link href="/puzzles/train?mode=daily">
                    <Play className="size-4" aria-hidden="true" />
                    Solve today&apos;s puzzle
                  </Link>
                </Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No daily puzzle is available because the puzzle dataset is empty.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="size-5 text-primary" aria-hidden="true" />
              Recommended practice
            </CardTitle>
            <CardDescription>
              Built from your puzzle rating, weakest themes, previous mistakes,
              training history, and difficulty preference.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {data.recommendedFocusLabels.length > 0 ? (
                <>
                  <span className="text-sm text-muted-foreground">Focus:</span>
                  {data.recommendedFocusLabels.map((label) => (
                    <Badge key={label} variant="secondary">
                      {label}
                    </Badge>
                  ))}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Complete a few themed puzzles and your weakest tactical themes
                  will appear here.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Difficulty focus
              </p>
              <PuzzleDifficultyPreference current={difficultyPreference} />
              <p className="text-xs text-muted-foreground">
                Preferred focus: {PUZZLE_DIFFICULTY_LABELS[difficultyPreference]}.
                Used when choosing recommended and custom puzzles.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href="/puzzles/train?mode=recommended">
                  <Target className="size-4" aria-hidden="true" />
                  Start recommended set
                </Link>
              </Button>
              {data.mistakeCount > 0 ? (
                <Button asChild size="sm" variant="outline">
                  <Link href="/puzzles/mistakes">
                    <RotateCcw className="size-4" aria-hidden="true" />
                    Review {data.mistakeCount}{" "}
                    {data.mistakeCount === 1 ? "mistake" : "mistakes"}
                  </Link>
                </Button>
              ) : null}
              <Button asChild size="sm" variant="ghost">
                <Link href="/puzzles/themes">
                  Browse themes
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Modes</CardTitle>
            <CardDescription>
              Every mode draws from the real puzzle database — no synthetic or
              unlimited-generated positions.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {[
              {
                href: "/puzzles/train?mode=rated",
                label: "Rated puzzles",
                icon: Trophy,
                detail: "Rating changes on first attempt",
              },
              {
                href: "/puzzles/train?mode=casual",
                label: "Casual puzzles",
                icon: Puzzle,
                detail: "Unrated continuous practice",
              },
              {
                href: "/puzzles/rush",
                label: "Puzzle Rush",
                icon: Timer,
                detail: "3 minutes · 3 lives",
              },
              {
                href: "/puzzles/survival",
                label: "Survival",
                icon: Flame,
                detail: "One life · no clock",
              },
              {
                href: "/puzzles/themes",
                label: "Theme practice",
                icon: BookOpen,
                detail: `${PUZZLE_CATEGORY_DEFINITIONS.length} tactical categories`,
              },
              {
                href: "/puzzles/train?mode=daily",
                label: "Daily challenge",
                icon: CheckCircle2,
                detail: "One featured puzzle per day",
              },
              {
                href: "/puzzles/train?mode=mistake",
                label: "Mistake review",
                icon: RotateCcw,
                detail: `${data.mistakeCount} unsolved mistake${data.mistakeCount === 1 ? "" : "s"}`,
              },
              {
                href: "/puzzles/train?mode=solved",
                label: "Previously solved",
                icon: History,
                detail: `${data.solvedCount} solved puzzle${data.solvedCount === 1 ? "" : "s"}`,
              },
            ].map((mode) => {
              const Icon = mode.icon;
              return (
                <Link
                  key={mode.href}
                  href={mode.href}
                  className="flex items-start gap-2 rounded-xl border border-border bg-background p-3 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{mode.label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {mode.detail}
                    </span>
                  </span>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LineChart className="size-5 text-primary" aria-hidden="true" />
              Rating history
            </CardTitle>
            <CardDescription>
              Every rated attempt changes your practice rating; replays are
              unrated.
            </CardDescription>
            <CardAction>
              <Button asChild variant="ghost" size="sm">
                <Link href="/puzzles/rating">Full graph</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <RatingChart points={data.ratingHistory} compact />
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="size-5 text-primary" aria-hidden="true" />
              Daily puzzle activity
            </CardTitle>
            <CardDescription>
              Puzzle attempts and solves across the last 14 days.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DailyActivityChart points={data.dailyActivity} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Strongest &amp; weakest themes</CardTitle>
            <CardDescription>
              Based on your solved attempts per theme (minimum 2 attempts).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Strongest
              </p>
              {data.strongestThemes.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {data.strongestThemes.map((item) => (
                    <Link
                      key={item.id}
                      href={`/puzzles/train?mode=theme&theme=${item.id}`}
                      className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
                    >
                      {item.label}{" "}
                      <span className="font-semibold tabular-nums">
                        {item.user?.accuracy}%
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Not enough theme attempts yet.
                </p>
              )}
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Weakest
              </p>
              {data.weakestThemes.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {data.weakestThemes.map((item) => (
                    <Link
                      key={item.id}
                      href={`/puzzles/train?mode=theme&theme=${item.id}`}
                      className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
                    >
                      {item.label}{" "}
                      <span className="font-semibold tabular-nums">
                        {item.user?.accuracy}%
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Solve at least two puzzles in a theme to see your weakest areas.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none" id="custom-session">
          <CardHeader>
            <CardTitle>Custom puzzle session</CardTitle>
            <CardDescription>
              Choose a theme, difficulty, rating range, and how many puzzles to
              attempt. The session stops when the target is reached or the
              filtered database records run out.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CustomSessionForm />
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle>Recent attempts</CardTitle>
          <CardDescription>
            Your latest puzzle attempts across all modes.
          </CardDescription>
          <CardAction>
            <Button asChild variant="ghost" size="sm">
              <Link href="/puzzles/history">Full history</Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {data.recentAttempts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center">
              <p className="text-sm font-medium">No puzzle attempts yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Start with rated puzzles or today&apos;s daily challenge.
              </p>
              <Button asChild size="sm" className="mt-3">
                <Link href="/puzzles/train?mode=rated">
                  <Play className="size-4" aria-hidden="true" />
                  Start your first puzzle
                </Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {data.recentAttempts.map((attempt) => (
                <div
                  key={attempt.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {attempt.solved ? (
                      <CheckCircle2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    ) : (
                      <RotateCcw className="size-4 shrink-0 text-destructive" aria-hidden="true" />
                    )}
                    <span className="font-medium">
                      Puzzle #{attempt.externalId ?? attempt.puzzleId.slice(0, 8)}
                    </span>
                    <Badge variant="outline">Rating {attempt.puzzleRating}</Badge>
                    <Badge variant="secondary" className="font-normal">
                      {PUZZLE_MODE_DB_LABELS[attempt.mode]}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {attempt.timeSpentSeconds !== null ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" aria-hidden="true" />
                        {formatSeconds(attempt.timeSpentSeconds)}
                      </span>
                    ) : null}
                    {attempt.ratingDelta !== null && attempt.ratingDelta !== 0 ? (
                      <span
                        className={
                          attempt.ratingDelta > 0
                            ? "font-medium text-primary"
                            : "font-medium text-destructive"
                        }
                      >
                        {attempt.ratingDelta > 0 ? "+" : ""}
                        {attempt.ratingDelta}
                      </span>
                    ) : null}
                    <span>{formatDateTime(attempt.attemptedAt)}</span>
                    <Link
                      href={`/puzzles/train?mode=casual&puzzleId=${attempt.puzzleId}`}
                      className="underline underline-offset-2 hover:text-foreground"
                    >
                      Practice
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardContent className="flex flex-col gap-3 py-4 text-xs leading-relaxed text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            {data.dataset.totalPuzzles.toLocaleString()} real puzzles from the{" "}
            <a
              href={data.dataset.sourceUrl ?? "https://database.lichess.org/#puzzles"}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {data.dataset.sourceName ?? "Lichess open puzzle database"}
            </a>{" "}
            ({data.dataset.sourceLicense ?? "CC0 1.0 Universal (Public Domain)"}
            {data.dataset.minRating !== null && data.dataset.maxRating !== null
              ? ` · ratings ${data.dataset.minRating}–${data.dataset.maxRating}`
              : ""}
            ). Every FEN and solution has been validated with chess.js.
          </p>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/puzzles/themes">
                <BookOpen className="size-4" aria-hidden="true" />
                Theme explorer
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/puzzles/history">History</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
