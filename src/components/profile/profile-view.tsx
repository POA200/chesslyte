import Link from "next/link";
import {
  Activity,
  Award,
  BookOpen,
  CalendarDays,
  Crown,
  Flame,
  Globe2,
  Lock,
  Medal,
  Puzzle,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/dashboard/stat-card";
import { formatLongDate, formatMonthYear, getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProfilePageData } from "@/server/db/queries/profile";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function outcomeTone(outcome: "win" | "loss" | "draw"): string {
  if (outcome === "win") return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  if (outcome === "loss") return "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300";
  return "border-border bg-muted/60 text-muted-foreground";
}

function achievementIcon(icon: string | null) {
  switch (icon) {
    case "puzzle":
      return Puzzle;
    case "flame":
      return Flame;
    case "crown":
      return Crown;
    case "graduation-cap":
      return BookOpen;
    case "swords":
      return Swords;
    case "target":
      return Target;
    case "castle":
      return Shield;
    case "trophy":
      return Trophy;
    case "library":
      return BookOpen;
    case "brain":
      return Sparkles;
    default:
      return Medal;
  }
}

export function ProfileView({ data }: { data: ProfilePageData }) {
  const { user, statistics } = data;
  const visibilityLabel =
    data.profileVisibility === "PUBLIC"
      ? "Public profile"
      : data.profileVisibility === "FRIENDS"
        ? "Friends-only profile"
        : "Private profile";

  if (!data.canView) {
    return (
      <div className="space-y-6">
        <Card className="shadow-none">
          <CardHeader>
            <div className="flex items-center gap-4">
              <Avatar className="size-16">
                {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
                <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary">
                  {getInitials(user.displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <CardTitle className="text-xl">{user.displayName}</CardTitle>
                <CardDescription>@{user.username}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/30 px-3 py-3 text-sm">
              <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <p>
                {data.restrictedReason === "friends_only"
                  ? "This profile is visible to friends only. Send a friend request from Play a Friend to see their chess progress."
                  : "This profile is private. The player has chosen not to share their statistics and activity."}
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/leaderboard">Back to leaderboard</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const ratingPercent = Math.max(
    0,
    Math.min(100, Math.round(((statistics.puzzleRating - 400) / 2800) * 100)),
  );
  const middlegamePercent =
    data.learning.middlegame.total > 0
      ? Math.round(
          (data.learning.middlegame.completed / data.learning.middlegame.total) * 100,
        )
      : 0;
  const endgamePercent =
    data.learning.endgame.total > 0
      ? Math.round(
          (data.learning.endgame.completed / data.learning.endgame.total) * 100,
        )
      : 0;
  const winPercent =
    statistics.gamesPlayed > 0
      ? Math.round((statistics.gamesWon / statistics.gamesPlayed) * 100)
      : 0;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <Avatar className="size-20 shrink-0">
            {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
            <AvatarFallback className="bg-primary/10 text-xl font-semibold text-primary">
              {getInitials(user.displayName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-semibold tracking-tight">
                {user.displayName}
              </h1>
              {data.viewerIsOwn ? <Badge variant="secondary">You</Badge> : null}
              <Badge variant="outline" className="gap-1">
                {data.profileVisibility === "PUBLIC" ? (
                  <Globe2 className="size-3" aria-hidden="true" />
                ) : (
                  <Lock className="size-3" aria-hidden="true" />
                )}
                {visibilityLabel}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">@{user.username}</p>
            <p
              className={
                user.bio
                  ? "max-w-2xl text-sm leading-relaxed text-pretty"
                  : "max-w-2xl text-sm text-muted-foreground"
              }
            >
              {user.bio ??
                (data.viewerIsOwn
                  ? "No bio yet. Tell the community what you're working on."
                  : "No bio yet.")}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                Joined {formatMonthYear(new Date(user.joinedAt))}
              </span>
              {user.countryCode ? (
                <span className="flex items-center gap-1.5">
                  <Globe2 className="size-3.5" aria-hidden="true" />
                  {user.countryCode}
                </span>
              ) : null}
              {data.leaderboard?.weeklyXpRank ? (
                <span className="flex items-center gap-1.5">
                  <Trophy className="size-3.5" aria-hidden="true" />
                  Weekly XP rank #{data.leaderboard.weeklyXpRank}
                </span>
              ) : null}
            </div>
          </div>
          {data.viewerIsOwn ? (
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button asChild variant="outline" size="sm" className="h-9">
                <Link href="/settings/profile">
                  <Settings className="size-3.5" aria-hidden="true" />
                  Edit profile
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="h-9">
                <Link href="/settings/privacy">Privacy</Link>
              </Button>
            </div>
          ) : (
            <Button asChild variant="outline" size="sm" className="h-9 shrink-0">
              <Link href="/play/friend">
                <Users className="size-3.5" aria-hidden="true" />
                Add friend
              </Link>
            </Button>
          )}
        </div>
      </section>

      <section
        aria-label="Profile statistics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Training XP"
          value={statistics.totalXp.toLocaleString()}
          hint="Separate from chess and puzzle ratings."
          icon={Sparkles}
        />
        <StatCard
          label="Current streak"
          value={`${statistics.currentStreak} ${statistics.currentStreak === 1 ? "day" : "days"}`}
          hint={`Longest streak: ${statistics.longestStreak} ${statistics.longestStreak === 1 ? "day" : "days"}`}
          icon={Flame}
        />
        <StatCard
          label="Puzzle rating"
          value={statistics.puzzleRating.toLocaleString()}
          hint={`Peak ${statistics.puzzlePeakRating} · ${statistics.puzzlesSolved.toLocaleString()} solved`}
          icon={Puzzle}
        />
        <StatCard
          label="Multiplayer"
          value={`${statistics.gamesWon}W / ${statistics.gamesDrawn}D / ${statistics.gamesLost}L`}
          hint={`${statistics.gamesPlayed} completed games · ${winPercent}% win rate`}
          icon={Swords}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="shadow-none" id="achievements">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="size-4 text-primary" aria-hidden="true" />
              Achievements
            </CardTitle>
            <CardDescription>
              {data.unlockedAchievementCount} of {data.totalAchievementCount} unlocked
              {data.viewerIsOwn
                ? "."
                : " — unlocked achievements are shown on public profiles."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.achievements.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                No achievements unlocked yet.
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {data.achievements.map((achievement) => {
                  const Icon = achievementIcon(achievement.icon);
                  return (
                    <li
                      key={achievement.slug}
                      className={cn(
                        "flex items-start gap-2.5 rounded-xl border px-3 py-2.5",
                        achievement.unlocked
                          ? "border-primary/25 bg-primary/5"
                          : "border-dashed border-border opacity-70",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                          achievement.unlocked
                            ? "bg-primary/10 text-primary"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{achievement.name}</p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {achievement.description}
                        </p>
                        {achievement.unlocked && achievement.unlockedAt ? (
                          <p className="mt-1 text-[0.65rem] text-muted-foreground">
                            Unlocked {formatWhen(achievement.unlockedAt)}
                          </p>
                        ) : data.viewerIsOwn ? (
                          <p className="mt-1 text-[0.65rem] text-muted-foreground">
                            Locked
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="size-4 text-primary" aria-hidden="true" />
                Learning progress
              </CardTitle>
              <CardDescription>
                Verified completion across Chesslyte learning modules.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>Middlegame Academy</span>
                  <span className="tabular-nums text-muted-foreground">
                    {data.learning.middlegame.completed} / {data.learning.middlegame.total}
                  </span>
                </div>
                <Progress value={middlegamePercent} aria-label="Middlegame lesson completion" className="h-2" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>Endgame Academy</span>
                  <span className="tabular-nums text-muted-foreground">
                    {data.learning.endgame.completed} / {data.learning.endgame.total}
                  </span>
                </div>
                <Progress value={endgamePercent} aria-label="Endgame lesson completion" className="h-2" />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-border px-3 py-2">
                  <p className="text-muted-foreground">Puzzles solved</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums">
                    {statistics.puzzlesSolved.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg border border-border px-3 py-2">
                  <p className="text-muted-foreground">Lessons completed</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums">
                    {statistics.lessonsCompleted.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg border border-border px-3 py-2">
                  <p className="text-muted-foreground">Opening lines practised</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums">
                    {data.learning.openingPracticeLines.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg border border-border px-3 py-2">
                  <p className="text-muted-foreground">Checkmate exercises</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums">
                    {data.learning.checkmateExercisesSolved.toLocaleString()}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline">Training time: {statistics.minutesStudied.toLocaleString()} min</Badge>
                <Badge variant="outline">
                  Style assessment: {data.learning.styleAssessmentCompleted ? "Completed" : "Not taken"}
                </Badge>
                <Badge variant="outline">
                  Puzzle accuracy:{" "}
                  {statistics.puzzlesAttempted > 0
                    ? `${Math.round((statistics.puzzlesSolved / statistics.puzzlesAttempted) * 100)}%`
                    : "—"}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="size-4 text-primary" aria-hidden="true" />
                Ranking snapshot
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">Global total XP rank</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {data.leaderboard?.totalXpRank ? `#${data.leaderboard.totalXpRank}` : "Unranked"}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">Weekly XP rank</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {data.leaderboard?.weeklyXpRank ? `#${data.leaderboard.weeklyXpRank}` : "Unranked"}
                </p>
              </div>
              <div className="col-span-2">
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href="/leaderboard">View full leaderboard</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4 text-primary" aria-hidden="true" />
              Recent activity
            </CardTitle>
            <CardDescription>
              Verified training events from every Chesslyte module.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentActivity.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                No recorded training activity yet.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.recentActivity.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{item.typeLabel}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.moduleLabel} · {item.resultLabel}
                        {item.durationSeconds
                          ? ` · ${formatDuration(item.durationSeconds)}`
                          : ""}
                      </p>
                      <p className="text-[0.65rem] text-muted-foreground">
                        {formatWhen(item.occurredAt)}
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
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Swords className="size-4 text-primary" aria-hidden="true" />
              Recent multiplayer games
            </CardTitle>
            <CardDescription>
              {data.recentGamesHidden
                ? "This player keeps their game history private."
                : "Completed games from Play a Friend."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentGamesHidden ? (
              <div className="flex items-start gap-2 rounded-xl border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                Game history is not shared with you.
              </div>
            ) : data.recentGames.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                No completed multiplayer games yet.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.recentGames.map((game) => (
                  <li key={game.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">vs {game.opponent}</p>
                      <p className="text-xs text-muted-foreground">
                        {game.color === "white" ? "White" : "Black"} ·{" "}
                        {game.timeControlLabel}
                        {game.endedAt ? ` · ${formatWhen(game.endedAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline" className={outcomeTone(game.outcome)}>
                        {game.outcomeLabel}
                      </Badge>
                      {data.viewerIsOwn ? (
                        <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
                          <Link href={`/play/friend/history/${game.id}`}>Replay</Link>
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border px-4 py-3 text-sm">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Timer className="size-3.5" aria-hidden="true" />
            Study time
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums">
            {statistics.minutesStudied.toLocaleString()} min
          </p>
        </div>
        <div className="rounded-xl border border-border px-4 py-3 text-sm">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Target className="size-3.5" aria-hidden="true" />
            Puzzle progress
          </p>
          <div className="mt-1 flex items-center gap-2">
            <Progress value={ratingPercent} className="h-2 flex-1" aria-label="Puzzle rating scale position" />
            <span className="text-xs tabular-nums text-muted-foreground">{statistics.puzzleRating}</span>
          </div>
        </div>
        <div className="rounded-xl border border-border px-4 py-3 text-sm">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Globe2 className="size-3.5" aria-hidden="true" />
            Joined
          </p>
          <p className="mt-1 text-sm font-medium">{formatLongDate(new Date(user.joinedAt))}</p>
        </div>
      </div>
    </div>
  );
}
