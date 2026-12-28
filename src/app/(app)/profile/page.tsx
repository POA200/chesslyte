import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  CalendarDays,
  Puzzle,
  Sparkles,
  Swords,
  Trophy,
  UserRoundPen,
} from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatMonthYear, getInitials } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { getProfileOverview } from "@/server/db/queries/profile";

export const metadata: Metadata = {
  title: "Profile",
};

export default async function ProfilePage() {
  const user = await requireUser();
  const overview = await getProfileOverview(user.id);

  if (!overview) {
    return (
      <ErrorState
        title="Profile unavailable"
        description="We couldn't load your profile right now. Please refresh the page."
      />
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Profile"
        description="Your chess identity on Chesslyte."
        actions={
          <Button asChild variant="outline" className="h-9 px-3.5">
            <Link href="/settings/profile">
              <UserRoundPen className="size-4" aria-hidden="true" />
              Edit profile
            </Link>
          </Button>
        }
      />

      <section className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <Avatar className="size-16 shrink-0">
            {user.avatarUrl ? (
              <AvatarImage src={user.avatarUrl} alt="" />
            ) : null}
            <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary">
              {getInitials(user.displayName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="space-y-0.5">
              <h2 className="font-heading text-xl font-semibold tracking-tight">
                {user.displayName}
              </h2>
              <p className="text-sm text-muted-foreground">@{user.username}</p>
            </div>
            <p
              className={
                overview.bio
                  ? "max-w-2xl text-sm leading-relaxed text-pretty"
                  : "text-sm text-muted-foreground"
              }
            >
              {overview.bio ??
                "No bio yet. Tell people what you're working on."}
            </p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Joined {formatMonthYear(overview.joinedAt)}
            </p>
          </div>
        </div>
      </section>

      <section
        aria-label="Profile statistics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Total XP"
          value={overview.totalXp.toLocaleString()}
          hint="Earned from lessons, puzzles, and games."
          icon={Sparkles}
        />
        <StatCard
          label="Puzzles solved"
          value={overview.puzzlesSolved.toLocaleString()}
          hint="Across all puzzle sets."
          icon={Puzzle}
        />
        <StatCard
          label="Lessons completed"
          value={overview.lessonsCompleted.toLocaleString()}
          hint="Across every learning path."
          icon={BookOpen}
        />
        <StatCard
          label="Achievements"
          value={`${overview.unlockedAchievements} / ${overview.totalAchievements}`}
          hint="Unlocked achievements."
          icon={Trophy}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Achievements</CardTitle>
            <CardDescription>
              Milestones you unlock as you learn and play.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              compact
              icon={Trophy}
              title="No achievements yet"
              description="Complete lessons, solve puzzles, and finish games to earn your first badge."
            />
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Recent games</CardTitle>
            <CardDescription>
              Games you finish on Chesslyte will appear here.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              compact
              icon={Swords}
              title="No games yet"
              description="Friendly games and analysis are on the way. Your results will be collected here."
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
