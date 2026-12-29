"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  Search,
  Target,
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
  type AcademyTrack,
} from "@/modules/academy/curriculum";
import { masteryLabel } from "@/modules/academy/progress";
import {
  ACADEMY_EVALUATION_LABELS,
  ACADEMY_OBJECTIVE_LABELS,
  type AcademyPracticeItem,
} from "@/modules/academy/types";

type StatusFilter = "all" | "not-started" | "in-progress" | "completed";

export function AcademyPracticeQueue({
  items,
  track,
}: {
  items: AcademyPracticeItem[];
  track: AcademyTrack;
}) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<"all" | AcademyLevel>("all");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) map.set(item.category, item.categoryLabel);
    return [...map.entries()].map(([id, label]) => ({ id, label }));
  }, [items]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (level !== "all" && item.level !== level) return false;
      if (category !== "all" && item.category !== category) return false;
      if (status === "completed" && !item.progress.completed) return false;
      if (
        status === "not-started" &&
        (item.progress.attempts > 0 || item.progress.completed)
      ) {
        return false;
      }
      if (
        status === "in-progress" &&
        (item.progress.attempts === 0 || item.progress.completed)
      ) {
        return false;
      }
      if (!needle) return true;
      return [
        item.title,
        item.categoryLabel,
        item.levelLabel,
        item.exercise.prompt,
        item.exercise.objective,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [category, items, level, query, status]);

  const hasFilters =
    query.trim().length > 0 ||
    level !== "all" ||
    category !== "all" ||
    status !== "all";
  const base = academyTrackBase(track);

  return (
    <div className="space-y-4">
      <div className="grid gap-2 rounded-xl border border-border bg-card p-3 md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))_auto] md:items-end">
        <div className="space-y-1">
          <label
            htmlFor="practice-search"
            className="text-xs font-medium text-muted-foreground"
          >
            Search practice positions
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="practice-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Title, plan, objective…"
              className="pl-8"
            />
          </div>
        </div>
        <div className="space-y-1">
          <label
            htmlFor="practice-level"
            className="text-xs font-medium text-muted-foreground"
          >
            Level
          </label>
          <select
            id="practice-level"
            value={level}
            onChange={(event) =>
              setLevel(event.target.value as "all" | AcademyLevel)
            }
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
          <label
            htmlFor="practice-category"
            className="text-xs font-medium text-muted-foreground"
          >
            Category
          </label>
          <select
            id="practice-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="all">All categories</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label
            htmlFor="practice-status"
            className="text-xs font-medium text-muted-foreground"
          >
            Progress
          </label>
          <select
            id="practice-status"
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
          disabled={!hasFilters}
          onClick={() => {
            setQuery("");
            setLevel("all");
            setCategory("all");
            setStatus("all");
          }}
          className="md:mb-0.5"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Clear
        </Button>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Showing {filtered.length} of {items.length}{" "}
        {track === "middlegame" ? "strategy exercises" : "endgame drills"}.
      </p>

      {filtered.length === 0 ? (
        <Card className="shadow-none">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <Search className="size-7 text-muted-foreground" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-medium">
                {items.length === 0
                  ? "No practice positions imported yet"
                  : "No practice positions match these filters"}
              </p>
              <p className="text-sm text-muted-foreground">
                {items.length === 0
                  ? "Run npm run content:import to load the validated academy curriculum."
                  : "Clear or broaden the filters to see more practice positions."}
              </p>
            </div>
            {hasFilters ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setLevel("all");
                  setCategory("all");
                  setStatus("all");
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            return (
              <Card key={item.id} size="sm" className="flex flex-col shadow-none">
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">{item.levelLabel}</Badge>
                    <Badge variant="outline">{item.categoryLabel}</Badge>
                    {item.progress.completed ? (
                      <Badge
                        variant="outline"
                        className="gap-1 border-success/25 bg-success-soft text-success"
                      >
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        Completed
                      </Badge>
                    ) : null}
                  </div>
                  <CardTitle className="text-base">{item.title}</CardTitle>
                  <CardDescription className="leading-relaxed">
                    {item.exercise.prompt}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.exercise.objective}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {item.estimatedMinutes} min
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Target className="size-3.5" aria-hidden="true" />
                      {item.exercise.kind === "best-move"
                        ? ACADEMY_EVALUATION_LABELS[item.exercise.evaluationKind]
                        : ACADEMY_OBJECTIVE_LABELS[
                            item.exercise.objectiveType
                          ]}
                    </span>
                  </div>
                  <div className="space-y-1 rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">
                        Mastery: {masteryLabel(item.progress.mastery)}
                      </span>
                      <MasteryDots mastery={item.progress.mastery} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.progress.attempts > 0
                        ? `${item.progress.correct} / ${item.progress.attempts} successful attempts`
                        : "Not attempted yet"}
                    </p>
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <Button asChild size="sm">
                      <Link href={academyPracticeHref(track, item.slug)}>
                        <Play className="size-3.5" aria-hidden="true" />
                        {item.progress.attempts > 0 ? "Practise again" : "Start"}
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`${base}/${item.slug}`}>Read lesson</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
