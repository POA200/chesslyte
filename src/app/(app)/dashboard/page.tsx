import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Flame,
  Puzzle,
  Sparkles,
  Target,
  Timer,
  Trophy,
} from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/dashboard/stat-card";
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
import { requireUser } from "@/server/auth/session";
import { getProgressOverview } from "@/server/db/queries/progress";
import { getAcademyDashboardSummary } from "@/server/db/queries/academy";

export const metadata: Metadata = {
  title: "Dashboard",
};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const user = await requireUser();
  const [overview, academySummary] = await Promise.all([
    getProgressOverview(user.id),
    getAcademyDashboardSummary(user.id),
  ]);
  const academyPercent =
    academySummary.totalLessons > 0
      ? Math.round(
          (academySummary.completedLessons / academySummary.totalLessons) * 100,
        )
      : 0;

  const firstName = user.displayName.split(/\s+/)[0] || user.displayName;
  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  const goalPercent =
    overview.dailyGoalMinutes > 0
      ? Math.min(
          100,
          Math.round((overview.minutesToday / overview.dailyGoalMinutes) * 100),
        )
      : 0;

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-5 rounded-2xl border border-primary/15 bg-primary/5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="space-y-1.5">
          <p className="text-sm text-muted-foreground">{today}</p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-[1.75rem]">
            {getGreeting()}, {firstName}.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty">
            Your workspace is ready. Openings, traps, puzzles, the Checkmate
            Academy, Chess Styles, and private games with friends are live,
            with progress and activity tracked in one place.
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
              ? "Keep the rhythm going today."
              : "Start a streak with your first study session."
          }
          icon={Flame}
        />
        <StatCard
          label="Total XP"
          value={overview.totalXp.toLocaleString()}
          hint="Earned from lessons, puzzles, and games."
          icon={Sparkles}
        />
        <StatCard
          label="Puzzles solved"
          value={overview.puzzlesSolved.toLocaleString()}
          hint={
            overview.puzzlesAttempted > 0
              ? `${overview.puzzlesAttempted.toLocaleString()} attempts so far.`
              : "Solve real puzzles to track accuracy and rating."
          }
          icon={Puzzle}
        />
        <StatCard
          label="Study time"
          value={`${overview.minutesThisWeek.toLocaleString()} min`}
          hint="In the last seven days."
          icon={Timer}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Daily goal</CardTitle>
            <CardDescription>
              {overview.dailyGoalMinutes} minutes of focused study per day
            </CardDescription>
            <CardAction>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
              >
                <Link href="/settings/preferences">Adjust</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-medium">
                {overview.minutesToday} of {overview.dailyGoalMinutes} minutes
                today
              </p>
              <span className="text-sm tabular-nums text-muted-foreground">
                {goalPercent}%
              </span>
            </div>
            <Progress
              value={goalPercent}
              aria-label="Daily study goal progress"
              className="h-2"
            />
            <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
              {overview.minutesToday > 0
                ? "Nice work today. Keep going to close out your goal."
                : "No study time logged yet today. Your goal will fill up as lessons, puzzles, and games are completed."}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Continue learning</CardTitle>
            <CardDescription>
              {academySummary.totalLessons > 0
                ? "Pick up your next middlegame or endgame lesson."
                : "Middlegame and endgame lessons will appear here once content is imported."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {academySummary.nextLesson ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    {academySummary.nextLesson.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {academySummary.nextLesson.track === "middlegame"
                      ? "Middlegame Academy"
                      : "Endgame Academy"}{" "}
                    · {academySummary.completedLessons} /{" "}
                    {academySummary.totalLessons} lessons complete · mastery avg{" "}
                    {academySummary.masteryAverage.toFixed(1)} / 5
                  </p>
                </div>
                <Progress
                  value={academyPercent}
                  className="h-2"
                  aria-label="Academy lesson completion"
                />
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link
                      href={`/learn/${
                        academySummary.nextLesson.track === "middlegame"
                          ? "middlegame"
                          : "endgames"
                      }/${academySummary.nextLesson.slug}`}
                    >
                      Continue lesson
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/learn/progress">View progress</Link>
                  </Button>
                </div>
              </div>
            ) : academySummary.totalLessons > 0 ? (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  All {academySummary.totalLessons} middlegame and endgame
                  lessons are marked complete. Review lessons to raise mastery
                  toward 5, or revisit the progress page for weak areas.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link href="/learn/progress">View progress</Link>
                  </Button>
                  <Button asChild size="sm" variant="ghost">
                    <Link href="/learn/middlegame">Browse academies</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <EmptyState
                compact
                icon={BookOpen}
                title="No academy lessons imported yet"
                description="Run npm run content:import to load the validated middlegame and endgame curriculum, then continue lessons here."
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link href="/learn">View learning hub</Link>
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Recommended practice</CardTitle>
            <CardDescription>
              Puzzle training, theme focus, and weak-area recommendations are
              available in the Puzzle Academy.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              compact
              icon={Target}
              title="Train your tactics"
              description="Solve rated puzzles, take on today's daily challenge, or ask the Puzzle Academy for recommendations based on your rating and weakest themes."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href="/puzzles">Open Puzzle Academy</Link>
                </Button>
              }
            />
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Achievements</CardTitle>
            <CardDescription>
              Milestones you unlock as you study and play.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              compact
              icon={Trophy}
              title="No achievements yet"
              description="Complete lessons, solve puzzles, and finish games to earn your first achievements."
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
