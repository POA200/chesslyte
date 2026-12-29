"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  Play,
  RotateCcw,
  Search,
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
import { academyPracticeHref, academyTrackBase } from "@/components/academy/links";
import {
  ACADEMY_LEVELS,
  ACADEMY_LEVEL_LABELS,
  type AcademyLevel,
} from "@/modules/academy/curriculum";
import { academyAccuracy, masteryLabel } from "@/modules/academy/progress";
import {
  ACADEMY_EVALUATION_LABELS,
  ACADEMY_OBJECTIVE_LABELS,
  type AcademyLandingData,
  type AcademyLessonSummary,
} from "@/modules/academy/types";

type StatusFilter = "all" | "not-started" | "in-progress" | "completed";

function matchesStatus(lesson: AcademyLessonSummary, status: StatusFilter): boolean {
  if (status === "all") return true;
  if (status === "completed") return lesson.completed;
  if (status === "not-started") return lesson.attempts === 0 && !lesson.completed;
  return lesson.attempts > 0 && !lesson.completed;
}

export function AcademyLanding({ data }: { data: AcademyLandingData }) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<"all" | AcademyLevel>("all");
  const [category, setCategory] = useState<string>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const base = academyTrackBase(data.track);

  const hasFilters =
    query.trim().length > 0 ||
    level !== "all" ||
    category !== "all" ||
    status !== "all";

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.lessons.filter((lesson) => {
      if (level !== "all" && lesson.level !== level) return false;
      if (category !== "all" && lesson.category !== category) return false;
      if (!matchesStatus(lesson, status)) return false;
      if (!needle) return true;
      const haystack = [
        lesson.title,
        lesson.summary,
        lesson.objective,
        lesson.slug,
        lesson.categoryLabel,
        lesson.levelLabel,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [category, data.lessons, level, query, status]);

  const filteredByCategory = useMemo(() => {
    return data.categories
      .map((group) => ({
        ...group,
        lessons: filtered.filter((lesson) => lesson.category === group.id),
      }))
      .filter((group) => group.lessons.length > 0);
  }, [data.categories, filtered]);

  const resetFilters = () => {
    setQuery("");
    setLevel("all");
    setCategory("all");
    setStatus("all");
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Lessons in {data.trackTitle}</p>
            <p className="text-2xl font-semibold tabular-nums">{data.totalLessons}</p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Completed</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.completedLessons}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Exercise objectives met</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.exerciseCompletedLessons}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Average mastery</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.masteryAverage.toFixed(1)}
              <span className="text-sm font-normal text-muted-foreground"> / 5</span>
            </p>
          </CardContent>
        </Card>
      </div>

      {!data.hasContent ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="size-5 text-primary" aria-hidden="true" />
              No academy lessons imported yet
            </CardTitle>
            <CardDescription>
              Structured lesson content lives in{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                content/academy/*.json
              </code>{" "}
              and must be validated and imported before lessons appear here.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <p>
              Run{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                npm run content:import
              </code>{" "}
              to import the {data.trackTitle.toLowerCase()} curriculum into the
              database. Every lesson is validated with chess.js before import,
              and practice positions are checked against Stockfish.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {data.hasContent && data.paths.length > 0 ? (
        <section aria-labelledby="learning-paths-heading" className="space-y-3">
          <div className="space-y-1">
            <h2 id="learning-paths-heading" className="font-heading text-lg font-semibold tracking-tight">
              Recommended learning paths
            </h2>
            <p className="text-sm text-muted-foreground">
              Follow a curated sequence from {data.paths[0]?.levelLabel ?? "Beginner"} through the topic categories.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {data.paths.map((path) => {
              const percent =
                path.totalLessons > 0
                  ? Math.round((path.completedLessons / path.totalLessons) * 100)
                  : 0;
              const nextHref = path.nextLessonSlug
                ? `${base}/${path.nextLessonSlug}`
                : null;
              return (
                <Card key={path.id} size="sm" className="shadow-none">
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <CardTitle className="text-base">{path.title}</CardTitle>
                        <CardDescription>{path.description}</CardDescription>
                      </div>
                      <Badge variant="outline" className="shrink-0">
                        {path.levelLabel}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          {path.completedLessons} / {path.totalLessons} lessons complete
                        </span>
                        <span>Mastery {path.masteryAverage.toFixed(1)} / 5</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-[width]"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                    {nextHref ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={nextHref}>
                          {path.completedLessons >= path.totalLessons ? (
                            <>
                              Review: {path.nextLessonTitle}
                              <ArrowRight className="size-3.5" aria-hidden="true" />
                            </>
                          ) : path.completedLessons > 0 ? (
                            <>
                              Continue: {path.nextLessonTitle}
                              <ArrowRight className="size-3.5" aria-hidden="true" />
                            </>
                          ) : (
                            <>
                              Start: {path.nextLessonTitle}
                              <ArrowRight className="size-3.5" aria-hidden="true" />
                            </>
                          )}
                        </Link>
                      </Button>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        All lessons in this path are complete. Review any lesson to
                        raise mastery.
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      <section aria-label="Lesson search and filters" className="space-y-3">
        <div className="grid gap-2 rounded-xl border border-border bg-card p-3 md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))_auto] md:items-end">
          <div className="space-y-1">
            <label htmlFor="academy-search" className="text-xs font-medium text-muted-foreground">
              Search lessons
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="academy-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Title, theme, objective…"
                className="pl-8"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="academy-level" className="text-xs font-medium text-muted-foreground">
              Level
            </label>
            <select
              id="academy-level"
              value={level}
              onChange={(event) => setLevel(event.target.value as "all" | AcademyLevel)}
              className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">All levels</option>
              {ACADEMY_LEVELS.map((item) => (
                <option key={item} value={item}>
                  {ACADEMY_LEVEL_LABELS[item]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="academy-category" className="text-xs font-medium text-muted-foreground">
              Category
            </label>
            <select
              id="academy-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">All categories</option>
              {data.categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="academy-status" className="text-xs font-medium text-muted-foreground">
              Progress
            </label>
            <select
              id="academy-status"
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
          Showing {filtered.length} of {data.lessons.length} lessons
          {category !== "all"
            ? ` in ${data.categories.find((item) => item.id === category)?.label ?? category}`
            : ""}
          .
        </p>
      </section>

      {data.hasContent && filtered.length === 0 ? (
        <Card className="shadow-none">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <Search className="size-7 text-muted-foreground" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-medium">No lessons match these filters</p>
              <p className="text-sm text-muted-foreground">
                Try a broader search or clear the filters to see all{" "}
                {data.totalLessons} lessons.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
              Clear filters
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-8">
        {filteredByCategory.map((group) => (
          <section key={group.id} aria-labelledby={`category-${group.id}`} className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="space-y-1">
                <h2
                  id={`category-${group.id}`}
                  className="font-heading text-lg font-semibold tracking-tight"
                >
                  {group.label}
                </h2>
                <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
                  {group.description}
                </p>
              </div>
              <Badge variant="outline" className="shrink-0">
                {group.completedLessons} / {group.totalLessons} completed
              </Badge>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {group.lessons.map((lesson) => {
                const accuracy = academyAccuracy(lesson);
                return (
                  <Card key={lesson.id} size="sm" className="flex flex-col shadow-none">
                    <CardHeader>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">{lesson.levelLabel}</Badge>
                        {lesson.completed ? (
                          <Badge
                            variant="outline"
                            className="gap-1 border-success/25 bg-success-soft text-success"
                          >
                            <CheckCircle2 className="size-3" aria-hidden="true" />
                            Completed
                          </Badge>
                        ) : null}
                        {!lesson.completed && lesson.attempts > 0 ? (
                          <Badge variant="outline">In progress</Badge>
                        ) : null}
                      </div>
                      <CardTitle className="text-base">
                        <Link
                          href={`${base}/${lesson.slug}`}
                          className="rounded-sm transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {lesson.title}
                        </Link>
                      </CardTitle>
                      <CardDescription className="leading-relaxed">
                        {lesson.summary}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-1 flex-col gap-3">
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {lesson.objective}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {lesson.estimatedMinutes} min
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Target className="size-3.5" aria-hidden="true" />
                          {lesson.exerciseKind === "best-move"
                            ? ACADEMY_EVALUATION_LABELS[lesson.evaluationKind]
                            : lesson.objectiveType
                              ? ACADEMY_OBJECTIVE_LABELS[lesson.objectiveType]
                              : "Engine drill"}
                        </span>
                      </div>
                      <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/20 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium">
                            Mastery: {masteryLabel(lesson.mastery)}
                          </span>
                          <MasteryDots mastery={lesson.mastery} />
                        </div>
                        {lesson.attempts > 0 ? (
                          <p className="text-xs text-muted-foreground">
                            {lesson.correct} / {lesson.attempts} correct ({accuracy}%
                            accuracy)
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Not attempted yet
                          </p>
                        )}
                      </div>
                      <div className="mt-auto flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`${base}/${lesson.slug}`}>Read lesson</Link>
                        </Button>
                        <Button asChild size="sm">
                          <Link href={academyPracticeHref(data.track, lesson.slug)}>
                            <Play className="size-3.5" aria-hidden="true" />
                            {data.track === "middlegame"
                              ? "Best-move exercise"
                              : "Play vs Stockfish"}
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <section className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:flex-row sm:items-start sm:p-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Trophy className="size-4" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-medium">How progress and mastery work</p>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            Every successful exercise or completed engine drill adds one mastery
            point up to 5. Failed attempts are recorded honestly toward your
            accuracy and never raise mastery. Best time is tracked from your
            successful attempts, and lesson activity counts toward your daily
            study totals.
          </p>
        </div>
      </section>
    </div>
  );
}
