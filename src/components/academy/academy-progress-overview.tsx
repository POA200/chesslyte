import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  History,
  Swords,
  Target,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { academyTrackBase } from "@/components/academy/links";
import { academyAccuracy, masteryLabel } from "@/modules/academy/progress";
import {
  ACADEMY_MASTERY_DESCRIPTION,
  type AcademyLandingData,
  type AcademyProgressOverview,
} from "@/modules/academy/types";

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function TrackSummary({
  track,
}: {
  track: AcademyLandingData;
}) {
  const base = academyTrackBase(track.track);
  const completedPercent =
    track.totalLessons > 0
      ? Math.round((track.completedLessons / track.totalLessons) * 100)
      : 0;
  return (
    <Card className="shadow-none">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              {track.track === "middlegame" ? (
                <Swords className="size-5 text-primary" aria-hidden="true" />
              ) : (
                <Trophy className="size-5 text-primary" aria-hidden="true" />
              )}
              {track.trackTitle}
            </CardTitle>
            <CardDescription>
              {track.completedLessons} of {track.totalLessons} lessons complete ·
              average mastery {track.masteryAverage.toFixed(1)} / 5
            </CardDescription>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href={base}>
              Open academy
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Lesson completion</span>
            <span>{completedPercent}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${completedPercent}%` }}
            />
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {track.categories.map((category) => {
            const percent =
              category.totalLessons > 0
                ? Math.round(
                    (category.completedLessons / category.totalLessons) * 100,
                  )
                : 0;
            const mastery =
              category.lessons.length > 0
                ? (
                    category.lessons.reduce(
                      (sum, lesson) => sum + lesson.mastery,
                      0,
                    ) / category.lessons.length
                  ).toFixed(1)
                : "0.0";
            return (
              <div
                key={category.id}
                className="space-y-1.5 rounded-lg border border-border/70 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">{category.label}</p>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {category.completedLessons}/{category.totalLessons}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary/80"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Mastery {mastery} / 5
                </p>
              </div>
            );
          })}
        </div>

        {track.paths.length > 0 ? (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Learning paths
            </p>
            <ul className="space-y-2">
              {track.paths.map((path) => (
                <li
                  key={path.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 p-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{path.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {path.completedLessons} / {path.totalLessons} lessons ·{" "}
                      {path.levelLabel}
                    </p>
                  </div>
                  {path.nextLessonSlug ? (
                    <Button asChild size="xs" variant="outline">
                      <Link href={`${base}/${path.nextLessonSlug}`}>
                        {path.completedLessons > 0 ? "Continue" : "Start"}
                      </Link>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function AcademyProgressOverview({
  overview,
}: {
  overview: AcademyProgressOverview;
}) {
  const allLessons = overview.tracks.flatMap((track) => track.lessons);
  const totalAttempts = allLessons.reduce(
    (sum, lesson) => sum + lesson.attempts,
    0,
  );
  const totalCorrect = allLessons.reduce(
    (sum, lesson) => sum + lesson.correct,
    0,
  );
  const overallAccuracy = academyAccuracy({
    attempts: totalAttempts,
    correct: totalCorrect,
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Lessons completed</p>
            <p className="text-2xl font-semibold tabular-nums">
              {overview.completedLessons}
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                / {overview.totalLessons}
              </span>
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Average mastery</p>
            <p className="text-2xl font-semibold tabular-nums">
              {overview.masteryAverage.toFixed(1)}
              <span className="text-sm font-normal text-muted-foreground"> / 5</span>
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Exercise attempts</p>
            <p className="text-2xl font-semibold tabular-nums">{totalAttempts}</p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Overall accuracy</p>
            <p className="text-2xl font-semibold tabular-nums">
              {totalAttempts > 0 ? `${overallAccuracy}%` : "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      {overview.totalLessons === 0 ? (
        <Card className="shadow-none">
          <CardContent className="py-6 text-center text-sm text-muted-foreground">
            No academy lessons are imported yet. Run{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              npm run content:import
            </code>{" "}
            to load the validated middlegame and endgame curriculum.
          </CardContent>
        </Card>
      ) : null}

      <section aria-labelledby="progress-paths-heading" className="space-y-3">
        <div className="space-y-1">
          <h2
            id="progress-paths-heading"
            className="font-heading text-lg font-semibold tracking-tight"
          >
            Curriculum progress
          </h2>
          <p className="text-sm text-muted-foreground">
            Track completion and mastery across every middlegame and endgame
            category.
          </p>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {overview.tracks.map((track) => (
            <TrackSummary key={track.track} track={track} />
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="size-5 text-primary" aria-hidden="true" />
              Recent practice
            </CardTitle>
            <CardDescription>
              Your latest lesson exercise and engine-drill attempts.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {overview.recentAttempts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No practice attempts yet. Complete an exercise from the
                Middlegame or Endgame Academy to see your history here.
              </p>
            ) : (
              <ul className="space-y-2">
                {overview.recentAttempts.map((attempt) => {
                  const base = academyTrackBase(attempt.track);
                  return (
                    <li
                      key={attempt.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 p-2.5"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`${base}/${attempt.lessonSlug}`}
                          className="truncate text-sm font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {attempt.lessonTitle}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {attempt.track === "middlegame" ? "Middlegame" : "Endgame"} ·{" "}
                          {attempt.kind === "best-move"
                            ? "Best move exercise"
                            : "Engine drill"}{" "}
                          · {formatDateTime(attempt.createdAt)}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          attempt.success
                            ? "gap-1 border-success/25 bg-success-soft text-success"
                            : "gap-1 border-destructive/30 bg-destructive/10 text-destructive"
                        }
                      >
                        {attempt.success ? (
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                        ) : (
                          <Target className="size-3" aria-hidden="true" />
                        )}
                        {attempt.success ? "Success" : "Not solved"}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card size="sm" className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="size-4 text-primary" aria-hidden="true" />
                How progress is calculated
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs leading-relaxed text-muted-foreground">
              <p>{ACADEMY_MASTERY_DESCRIPTION}</p>
              <p>
                Accuracy counts every recorded attempt, including retries and
                failed engine drills. Best time only improves on successful
                attempts. Mastery is a study-progress indicator, not an
                over-the-board or online chess rating.
              </p>
              <p className="flex items-start gap-1.5">
                <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                Lesson completions also contribute to your daily study activity
                and profile lesson count.
              </p>
            </CardContent>
          </Card>
          <Card size="sm" className="shadow-none">
            <CardContent className="space-y-2 text-xs leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">
                Mastery scale: {masteryLabel(0)} → {masteryLabel(5)}
              </p>
              <p>
                Each successful attempt adds one mastery point up to 5. Failed
                attempts never reduce mastery, but they do reduce accuracy.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
