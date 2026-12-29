"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, FilterX, Search, ShieldCheck, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DIFFICULTY_LABELS, SIDE_LABELS } from "@/modules/openings/types";
import type { TrapLibraryItem } from "@/modules/openings/view-types";

const ALL = "all";

export function TrapLibrary({ items }: { items: TrapLibraryItem[] }) {
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState(ALL);
  const [side, setSide] = useState(ALL);
  const [opening, setOpening] = useState(ALL);
  const [progressFilter, setProgressFilter] = useState<"all" | "todo" | "done">("all");

  const openings = useMemo(
    () =>
      [...new Set(items.map((item) => item.openingLabel).filter((value): value is string => Boolean(value)))].sort(
        (a, b) => a.localeCompare(b),
      ),
    [items],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (difficulty !== ALL && item.difficulty !== difficulty) return false;
      if (side !== ALL && item.side !== side) return false;
      if (opening !== ALL && item.openingLabel !== opening) return false;
      const allDone =
        item.learnCompleted && item.practiceCompleted && item.defenseCompleted;
      if (progressFilter === "done" && !allDone) return false;
      if (progressFilter === "todo" && allDone) return false;
      if (!needle) return true;
      return [item.title, item.description, item.openingLabel ?? "", item.ecoCode ?? "", item.side ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [difficulty, items, opening, progressFilter, query, side]);

  const hasFilters =
    query.trim().length > 0 ||
    difficulty !== ALL ||
    side !== ALL ||
    opening !== ALL ||
    progressFilter !== "all";

  const reset = () => {
    setQuery("");
    setDifficulty(ALL);
    setSide(ALL);
    setOpening(ALL);
    setProgressFilter("all");
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="trap-search" className="text-xs font-medium text-muted-foreground">
            Search traps
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="trap-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by trap name, opening, idea, or ECO…"
              className="pl-9"
            />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Opening</label>
          <Select value={opening} onValueChange={setOpening}>
            <SelectTrigger className="w-full" aria-label="Filter by opening">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All openings</SelectItem>
              {openings.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Side</label>
          <Select value={side} onValueChange={setSide}>
            <SelectTrigger className="w-full" aria-label="Filter by trap side">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>White & Black traps</SelectItem>
              <SelectItem value="WHITE">White sets the trap</SelectItem>
              <SelectItem value="BLACK">Black sets the trap</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Difficulty</label>
          <Select value={difficulty} onValueChange={setDifficulty}>
            <SelectTrigger className="w-full" aria-label="Filter by difficulty">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Any difficulty</SelectItem>
              {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Progress</label>
          <Select
            value={progressFilter}
            onValueChange={(value) =>
              setProgressFilter(value as "all" | "todo" | "done")
            }
          >
            <SelectTrigger className="w-full" aria-label="Filter by progress">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All traps</SelectItem>
              <SelectItem value="todo">Not fully completed</SelectItem>
              <SelectItem value="done">Completed all modes</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>
          Showing {filtered.length} of {items.length} verified traps
        </span>
        {hasFilters ? (
          <Button type="button" variant="ghost" size="xs" onClick={reset}>
            <FilterX className="size-3" aria-hidden="true" />
            Clear filters
          </Button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <Card className="shadow-none">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Target className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">No traps match these filters</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Try a broader search or clear the filters to see every trap.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={reset}>
              Clear filters
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((trap) => {
            const doneCount = [
              trap.learnCompleted,
              trap.practiceCompleted,
              trap.defenseCompleted,
            ].filter(Boolean).length;
            return (
              <Link
                key={trap.id}
                href={`/learn/traps/${trap.slug}`}
                className="group flex flex-col rounded-2xl bg-card p-5 ring-1 ring-foreground/10 transition-colors hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {trap.ecoCode ? (
                      <Badge variant="secondary" className="font-mono text-[0.68rem]">
                        {trap.ecoCode}
                      </Badge>
                    ) : null}
                    {trap.side ? (
                      <Badge variant="outline" className="text-[0.68rem]">
                        {SIDE_LABELS[trap.side]} trap
                      </Badge>
                    ) : null}
                    <Badge variant="outline" className="text-[0.68rem]">
                      {DIFFICULTY_LABELS[trap.difficulty]}
                    </Badge>
                  </div>
                  {trap.isVerified ? (
                    <ShieldCheck
                      className="size-4 shrink-0 text-primary"
                      aria-label="Verified trap line"
                    />
                  ) : null}
                </div>
                <h2 className="mt-3 font-heading text-lg font-semibold tracking-tight">
                  {trap.title}
                </h2>
                {trap.openingLabel ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {trap.openingLabel}
                  </p>
                ) : null}
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {trap.description}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant={trap.learnCompleted ? "secondary" : "outline"}
                    className="text-[0.64rem]"
                  >
                    {trap.learnCompleted ? (
                      <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
                    ) : null}
                    Learn
                  </Badge>
                  <Badge
                    variant={trap.practiceCompleted ? "secondary" : "outline"}
                    className="text-[0.64rem]"
                  >
                    {trap.practiceCompleted ? (
                      <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
                    ) : null}
                    Practice
                  </Badge>
                  <Badge
                    variant={trap.defenseCompleted ? "secondary" : "outline"}
                    className="text-[0.64rem]"
                  >
                    {trap.defenseCompleted ? (
                      <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
                    ) : null}
                    Defense
                  </Badge>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                  <span>
                    {trap.moveCount} plies · {doneCount}/3 modes
                  </span>
                  <span className="font-medium text-primary transition-colors group-hover:text-primary/80">
                    Open trap →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
