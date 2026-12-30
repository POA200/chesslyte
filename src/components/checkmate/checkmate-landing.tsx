"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Database,
  Play,
  RotateCcw,
  Search,
  Sparkles,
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
import { Input } from "@/components/ui/input";
import { MasteryDots } from "@/components/academy/mastery-dots";
import { masteryLabel } from "@/modules/academy/progress";
import type {
  CheckmateLandingData,
  CheckmatePatternDifficulty,
  CheckmatePatternSummary,
} from "@/modules/checkmate-patterns";

const DIFFICULTIES: CheckmatePatternDifficulty[] = [
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
];

const DIFFICULTY_LABELS: Record<CheckmatePatternDifficulty, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};

const DIFFICULTY_DESCRIPTIONS: Record<CheckmatePatternDifficulty, string> = {
  BEGINNER: "Essential mates every player should know by heart.",
  INTERMEDIATE: "Classic tactical patterns and sacrificial finishes.",
  ADVANCED: "Minor-piece and complex mating nets for deeper calculation.",
};

type StatusFilter = "all" | "not-started" | "in-progress" | "completed";

function matchesStatus(pattern: CheckmatePatternSummary, status: StatusFilter) {
  if (status === "all") return true;
  if (status === "completed") return pattern.completed;
  if (status === "not-started") {
    return pattern.attempts === 0 && pattern.mastery === 0 && !pattern.completed;
  }
  return pattern.attempts > 0 && !pattern.completed;
}

export function CheckmateLanding({ data }: { data: CheckmateLandingData }) {
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState<"all" | CheckmatePatternDifficulty>(
    "all",
  );
  const [status, setStatus] = useState<StatusFilter>("all");

  const hasFilters =
    query.trim().length > 0 || difficulty !== "all" || status !== "all";

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.patterns.filter((pattern) => {
      if (difficulty !== "all" && pattern.difficulty !== difficulty) return false;
      if (!matchesStatus(pattern, status)) return false;
      if (!needle) return true;
      return [pattern.name, pattern.tagline, pattern.slug, pattern.difficulty]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [data.patterns, difficulty, query, status]);

  const groups = DIFFICULTIES.map((level) => ({
    level,
    label: DIFFICULTY_LABELS[level],
    description: DIFFICULTY_DESCRIPTIONS[level],
    patterns: filtered.filter((pattern) => pattern.difficulty === level),
  })).filter((group) => group.patterns.length > 0);

  const resetFilters = () => {
    setQuery("");
    setDifficulty("all");
    setStatus("all");
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Patterns</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.overview.totalPatterns}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Practice exercises</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.overview.totalExercises}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Patterns completed</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.overview.patternsCompleted}
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                / {data.overview.totalPatterns}
              </span>
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Average mastery</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.overview.masteryAverage.toFixed(1)}
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                / 5
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-primary/25 bg-primary/[0.04] shadow-none">
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="flex items-center gap-2 font-medium">
              <Target className="size-4 text-primary" aria-hidden="true" />
              Ready to test your pattern recognition?
            </p>
            <p className="text-sm text-muted-foreground">
              Identify the pattern, find mating moves, and solve mate-in-1, mate-in-2,
              and mate-in-3 exercises. Accuracy and mastery are saved to your account.
            </p>
          </div>
          <Button asChild className="shrink-0">
            <Link href="/learn/checkmate-patterns/practice">
              <Play className="size-4" aria-hidden="true" />
              Open practice
            </Link>
          </Button>
        </CardContent>
      </Card>

      {!data.hasContent ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="size-5 text-primary" aria-hidden="true" />
              No checkmate patterns imported yet
            </CardTitle>
            <CardDescription>
              Structured content lives in{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                content/checkmate-patterns/patterns.json
              </code>
              . Run{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                npm run content:import
              </code>{" "}
              to validate and import the academy.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <section aria-label="Checkmate pattern search and filters" className="space-y-3">
          <div className="grid gap-2 rounded-xl border border-border bg-card p-3 md:grid-cols-[minmax(0,1.6fr)_repeat(2,minmax(0,1fr))_auto] md:items-end">
            <div className="space-y-1">
              <label
                htmlFor="checkmate-search"
                className="text-xs font-medium text-muted-foreground"
              >
                Search patterns
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="checkmate-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Back-rank, smothered, Arabian…"
                  className="pl-8"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label
                htmlFor="checkmate-difficulty"
                className="text-xs font-medium text-muted-foreground"
              >
                Difficulty
              </label>
              <select
                id="checkmate-difficulty"
                value={difficulty}
                onChange={(event) =>
                  setDifficulty(
                    event.target.value as "all" | CheckmatePatternDifficulty,
                  )
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">All levels</option>
                {DIFFICULTIES.map((level) => (
                  <option key={level} value={level}>
                    {DIFFICULTY_LABELS[level]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label
                htmlFor="checkmate-status"
                className="text-xs font-medium text-muted-foreground"
              >
                Progress
              </label>
              <select
                id="checkmate-status"
                value={status}
                onChange={(event) => setStatus(event.target.value as StatusFilter)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">All progress</option>
                <option value="not-started">Not started</option>
                <option value="in-progress">In progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetFilters}
              disabled={!hasFilters}
              className="md:mb-0.5"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Clear
            </Button>
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            Showing {filtered.length} of {data.patterns.length} patterns.
          </p>
        </section>
      )}

      {data.hasContent && filtered.length === 0 ? (
        <Card className="shadow-none">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <Search className="size-7 text-muted-foreground" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-medium">No patterns match these filters</p>
              <p className="text-sm text-muted-foreground">
                Try a broader search or clear the filters to see all{" "}
                {data.patterns.length} patterns.
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
              Clear filters
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {groups.map((group) => (
        <section
          key={group.level}
          aria-labelledby={`checkmate-${group.level.toLowerCase()}`}
          className="space-y-3"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="space-y-0.5">
              <h2
                id={`checkmate-${group.level.toLowerCase()}`}
                className="font-heading text-lg font-semibold tracking-tight"
              >
                {group.label}
              </h2>
              <p className="text-sm text-muted-foreground">{group.description}</p>
            </div>
            <Badge variant="outline" className="gap-1">
              <Crown className="size-3" aria-hidden="true" />
              {group.patterns.length} patterns
            </Badge>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {group.patterns.map((pattern) => (
              <Card
                key={pattern.slug}
                size="sm"
                className="flex flex-col shadow-none transition-colors hover:border-primary/40"
              >
                <CardHeader className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <CardTitle className="text-base leading-snug">
                        {pattern.name}
                      </CardTitle>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[0.65rem]">
                          {DIFFICULTY_LABELS[pattern.difficulty]}
                        </Badge>
                        {pattern.kind === "attacking-motif" ? (
                          <Badge
                            variant="outline"
                            className="gap-1 border-highlight/35 bg-highlight-soft text-[0.65rem] text-highlight-foreground dark:text-highlight"
                          >
                            <Sparkles className="size-2.5" aria-hidden="true" />
                            Attacking motif
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                    {pattern.completed ? (
                      <CheckCircle2
                        className="size-5 shrink-0 text-success"
                        aria-label="Completed"
                      />
                    ) : null}
                  </div>
                  <CardDescription className="leading-relaxed">
                    {pattern.tagline}
                  </CardDescription>
                </CardHeader>
                <CardContent className="mt-auto space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {pattern.estimatedMinutes} min
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Target className="size-3.5" aria-hidden="true" />
                      {pattern.exerciseCount} exercises
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 p-2">
                    <div className="space-y-0.5">
                      <p className="text-[0.68rem] text-muted-foreground">
                        Pattern mastery
                      </p>
                      <MasteryDots mastery={pattern.mastery} showLabel />
                    </div>
                    <div className="text-right">
                      <p className="text-[0.68rem] text-muted-foreground">Accuracy</p>
                      <p className="text-sm font-semibold tabular-nums">
                        {pattern.attempts > 0 ? `${pattern.accuracy}%` : "—"}
                      </p>
                    </div>
                  </div>
                  <p className="text-[0.68rem] text-muted-foreground">
                    {pattern.attempts > 0
                      ? `${masteryLabel(pattern.mastery)} · ${pattern.correct}/${pattern.attempts} correct`
                      : "Not practised yet"}
                  </p>
                  <div className="flex gap-2">
                    <Button asChild size="sm" variant="outline" className="flex-1">
                      <Link href={`/learn/checkmate-patterns/${pattern.slug}`}>
                        View pattern
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button asChild size="sm" className="flex-1">
                      <Link
                        href={`/learn/checkmate-patterns/practice?exercise=${pattern.slug}-primary`}
                      >
                        <Trophy className="size-3.5" aria-hidden="true" />
                        Practise
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
