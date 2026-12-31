import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  BookOpen,
  Flame,
  Puzzle,
  Sparkles,
  Timer,
  Trophy,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { WeeklyActivityChart } from "@/components/charts/weekly-activity-chart";
import { TrainingDistributionChart } from "@/components/charts/training-distribution-chart";
import { ModuleCompletionChart } from "@/components/charts/module-completion-chart";
import { PuzzleAccuracyChart } from "@/components/charts/puzzle-accuracy-chart";
import { RatingChart } from "@/components/puzzles/rating-chart";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { getTrainingStatisticsData } from "@/server/db/queries/statistics";

export const metadata: Metadata = {
  title: "Training Statistics",
};

export default async function TrainingStatisticsPage() {
  const user = await requireUser();
  const data = await getTrainingStatisticsData(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Training statistics"
        description="Charts and totals computed from your centralized activity log, puzzle attempts, lesson progress, and multiplayer games."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/leaderboard">Leaderboard</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/learn/progress">Academy mastery</Link>
            </Button>
          </>
        }
      />

      <section aria-label="Training summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Training XP"
          value={data.totalXp.toLocaleString()}
          hint="Separate from puzzle and multiplayer ratings."
          icon={Sparkles}
        />
        <StatCard
          label="Current streak"
          value={`${data.currentStreak} ${data.currentStreak === 1 ? "day" : "days"}`}
          hint={`Longest: ${data.longestStreak} ${data.longestStreak === 1 ? "day" : "days"}`}
          icon={Flame}
        />
        <StatCard
          label="Puzzle rating"
          value={data.puzzleRating.toLocaleString()}
          hint={`Peak ${data.puzzlePeakRating} · ${data.puzzlesSolved} solved`}
          icon={Puzzle}
        />
        <StatCard
          label="Training time"
          value={`${data.minutesStudied.toLocaleString()} min`}
          hint={`${data.gamesPlayed} multiplayer games · ${data.gamesWon} wins`}
          icon={Timer}
        />
      </section>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="size-4 text-primary" aria-hidden="true" />
            Daily training activity
          </CardTitle>
          <CardDescription>
            Last 30 days of recorded training minutes in {data.timeZone.replace(/_/g, " ")}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WeeklyActivityChart points={data.dailyActivity} labelEvery={5} />
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Puzzle rating progression</CardTitle>
            <CardDescription>
              Your Elo-style Chesslyte puzzle practice rating — not an official
              chess rating.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RatingChart
              points={data.ratingHistory}
              emptyMessage="Complete rated puzzles to build your rating progression chart."
            />
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Puzzle accuracy</CardTitle>
            <CardDescription>
              Solved attempts compared with all recorded puzzle attempts.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PuzzleAccuracyChart {...data.puzzleAccuracy} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Training distribution</CardTitle>
            <CardDescription>
              Verified activity events grouped by learning module.
            </CardDescription>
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
            <CardDescription>
              Completed published lessons per academy module.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ModuleCompletionChart items={data.learningCompletion} />
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="size-4 text-primary" aria-hidden="true" />
            Module highlights
          </CardTitle>
          <CardDescription>
            A quick look at the breadth of your training.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.moduleHighlights.map((item) => (
            <div key={item.label} className="rounded-xl border border-border p-3">
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{item.value}</p>
              <Button asChild variant="ghost" size="sm" className="mt-2 h-7 px-2 text-xs">
                <Link href={item.href}>Open module</Link>
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <p className="rounded-xl border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        Achievements unlocked: {data.achievements.unlocked} of {data.achievements.total}. All
        figures are computed from server-side database records; changing timezone only affects
        future day boundaries and leaderboard windows use UTC.
      </p>
    </div>
  );
}
