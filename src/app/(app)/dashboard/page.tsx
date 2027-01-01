import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  Flame,
  Puzzle,
  Sparkles,
  Target,
  Timer,
  Trophy,
} from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import { WeeklyActivityChart } from "@/components/charts/weekly-activity-chart";
import { TrainingDistributionChart } from "@/components/charts/training-distribution-chart";
import { ModuleCompletionChart } from "@/components/charts/module-completion-chart";
import { PuzzleAccuracyChart } from "@/components/charts/puzzle-accuracy-chart";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/server/auth/session";
import { ensureDailyTrainingReminder } from "@/server/notifications/reminders";
import { getDashboardData } from "@/server/db/queries/dashboard";

export const metadata: Metadata = {
  title: "Dashboard",
};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(date);
}

export default async function DashboardPage() {
  const user = await requireUser();
  await ensureDailyTrainingReminder(user.id).catch(() => undefined);
  const data = await getDashboardData(user.id);
  const { overview, academy, leaderboard, achievements } = data;

  const firstName = user.displayName.split(/\s+/)[0] || user.displayName;
  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: overview.timeZone,
  }).format(new Date());

  const goalPercent =
    overview.dailyGoalMinutes > 0
      ? Math.min(
          100,
          Math.round((overview.minutesToday / overview.dailyGoalMinutes) * 100),
        )
      : 0;
  const academyPercent =
    academy.totalLessons > 0
      ? Math.round((academy.completedLessons / academy.totalLessons) * 100)
      : 0;

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-5 rounded-2xl border border-primary/15 bg-primary/5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="space-y-1.5">
          <p className="text-sm text-muted-foreground">
            {today} · {overview.timeZone.replace(/_/g, " ")}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-[1.75rem]">
            {getGreeting()}, {firstName}.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty">
            Every puzzle, lesson, opening line, checkmate drill, and game feeds
            your centralized training record. Keep the streak moving and see
            your progress build over time.
          </p>
        </div>
        <Button asChild className="h-10 shrink-0 px-4">
          <Link href="/learn">
            Explore learning paths
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </section>

      <section aria-label="Your statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Current streak"
          value={`${overview.currentStreak} ${overview.currentStreak === 1 ? "day" : "days"}`}
          hint={
            overview.currentStreak > 0
              ? `Longest streak: ${overview.longestStreak} ${overview.longestStreak === 1 ? "day" : "days"}`
              : "Finish a qualifying activity to start your streak."
          }
          icon={Flame}
        />
        <StatCard
          label="Training XP"
          value={overview.totalXp.toLocaleString()}
          hint={`${data.weeklyXp.toLocaleString()} XP this week · separate from ratings`}
          icon={Sparkles}
        />
        <StatCard
          label="Puzzle rating"
          value={overview.puzzleRating.toLocaleString()}
          hint={`${overview.puzzlesSolved.toLocaleString()} puzzles solved`}
          icon={Puzzle}
        />
        <StatCard
          label="Leaderboard"
          value={
            leaderboard.weeklyXpRank
              ? `#${leaderboard.weeklyXpRank} weekly XP`
              : leaderboard.totalXpRank
                ? `#${leaderboard.totalXpRank} total XP`
                : "Unranked"
          }
          hint={
            leaderboard.totalXpRank
              ? `#${leaderboard.totalXpRank} all-time XP · ${leaderboard.totalXp.toLocaleString()} XP`
              : "Record qualifying training to enter the leaderboard."
          }
          icon={Trophy}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Daily training goal</CardTitle>
            <CardDescription>
              {overview.dailyGoalMinutes} minutes of focused study per day
            </CardDescription>
            <CardAction>
              <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
                <Link href="/settings/preferences">Adjust</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-medium">
                {overview.minutesToday} of {overview.dailyGoalMinutes} minutes today
              </p>
              <span className="text-sm tabular-nums text-muted-foreground">
                {goalPercent}%
              </span>
            </div>
            <Progress
              value={goalPercent}
              aria-label="Daily training goal progress"
              className="h-2"
            />
            <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
              {overview.minutesToday > 0
                ? overview.minutesToday >= overview.dailyGoalMinutes
                  ? "Daily goal reached. Every further qualifying activity adds to your training record."
                  : "Nice work today — your daily streak credit is locked in. Keep going to reach your daily goal."
                : "No qualifying training recorded yet today. A solved puzzle, completed lesson, or finished game counts."}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Recommended next lesson</CardTitle>
            <CardDescription>
              {academy.totalLessons > 0
                ? "Your next uncompleted middlegame or endgame lesson."
                : "Academy lessons will appear once content is imported."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {academy.nextLesson ? (
              <div className="space-y-3">
                <p className="text-sm font-medium">{academy.nextLesson.title}</p>
                <p className="text-xs text-muted-foreground">
                  {academy.nextLesson.track === "middlegame"
                    ? "Middlegame Academy"
                    : "Endgame Academy"}{" "}
                  · {academy.completedLessons} / {academy.totalLessons} complete · mastery avg{" "}
                  {academy.masteryAverage.toFixed(1)} / 5
                </p>
                <Progress value={academyPercent} className="h-2" aria-label="Academy lesson completion" />
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link
                      href={`/learn/${
                        academy.nextLesson.track === "middlegame"
                          ? "middlegame"
                          : "endgames"
                      }/${academy.nextLesson.slug}`}
                    >
                      Continue lesson
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/coach">Full coach plan</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {academy.totalLessons > 0
                    ? "All middlegame and endgame lessons are complete. Review weaker areas or keep mastery sharp."
                    : "Once the academy curriculum is imported, your next recommended lesson appears here."}
                </p>
                <Button asChild size="sm" variant="outline">
                  <Link href="/coach">Get a training recommendation</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarCheck className="size-4 text-primary" aria-hidden="true" />
              Weekly training activity
            </CardTitle>
            <CardDescription>
              Recorded training minutes and daily qualification over the last seven
              days in {overview.timeZone.replace(/_/g, " ")}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <WeeklyActivityChart points={overview.weeklyActivity} />
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-4 text-primary" aria-hidden="true" />
              Recent training activity
            </CardTitle>
            <CardDescription>
              The latest verified events from your centralized training record.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentActivity.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
                No activity recorded yet. Solve a puzzle or complete a lesson to
                begin.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.recentActivity.slice(0, 5).map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.typeLabel}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.moduleLabel} · {item.resultLabel} · {formatWhen(item.occurredAt)}
                      </p>
                    </div>
                    {item.xpAwarded > 0 ? (
                      <Badge variant="secondary" className="shrink-0 tabular-nums">
                        +{item.xpAwarded} XP
                      </Badge>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/profile">View all activity</Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href="/progress">Training statistics</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Puzzle className="size-4 text-primary" aria-hidden="true" />
              Puzzle accuracy
            </CardTitle>
            <CardDescription>Across all recorded puzzle attempts.</CardDescription>
          </CardHeader>
          <CardContent>
            <PuzzleAccuracyChart {...data.puzzleAccuracy} />
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="size-4 text-primary" aria-hidden="true" />
              Training distribution
            </CardTitle>
            <CardDescription>Activity events by module.</CardDescription>
          </CardHeader>
          <CardContent>
            <TrainingDistributionChart items={data.trainingDistribution} />
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="size-4 text-primary" aria-hidden="true" />
              Learning module completion
            </CardTitle>
            <CardDescription>Published lessons completed per academy.</CardDescription>
          </CardHeader>
          <CardContent>
            <ModuleCompletionChart items={data.learningCompletion} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="size-4 text-primary" aria-hidden="true" />
              Achievements
            </CardTitle>
            <CardDescription>
              {achievements.unlockedCount} of {achievements.totalCount} unlocked.
            </CardDescription>
            <CardAction>
              <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
                <Link href="/profile#achievements">View all</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {achievements.recent.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-5 text-sm text-muted-foreground">
                Complete qualifying training to unlock your first achievement.
              </p>
            ) : (
              <ul className="space-y-2">
                {achievements.recent.map((achievement) => (
                  <li
                    key={achievement.slug}
                    className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2"
                  >
                    <Award className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{achievement.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {achievement.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Recent lessons</CardTitle>
            <CardDescription>
              Your latest academy lesson activity.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentLessons.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  You have not started an academy lesson yet. Pick a recommended
                  lesson to build your first learning progress.
                </p>
                <Button asChild size="sm" variant="outline">
                  <Link href="/learn/middlegame">Browse middlegame lessons</Link>
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {data.recentLessons.slice(0, 4).map((lesson) => (
                  <li key={`${lesson.module}-${lesson.slug}`} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <Link
                        href={lesson.href}
                        className="block truncate text-sm font-medium hover:underline"
                      >
                        {lesson.title}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {lesson.track === "middlegame" ? "Middlegame" : "Endgame"} ·{" "}
                        {lesson.status === "COMPLETED" ? "Completed" : "In progress"} · mastery{" "}
                        {lesson.mastery}/5
                      </p>
                    </div>
                    <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
                      <Link href={lesson.href}>Open</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild variant="ghost" size="sm">
                <Link href="/learn/progress">Academy progress</Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href="/puzzles">Puzzle Academy</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
        <p className="flex items-center gap-2 text-muted-foreground">
          <Timer className="size-4" aria-hidden="true" />
          Study time all-time:{" "}
          <span className="font-medium text-foreground">
            {data.overview.minutesThisWeek} min this week
          </span>
        </p>
        <p className="flex items-center gap-2 text-muted-foreground">
          <Trophy className="size-4" aria-hidden="true" />
          <Link href="/leaderboard" className="font-medium text-primary hover:underline">
            Open global leaderboard
          </Link>
        </p>
      </section>
    </div>
  );
}
