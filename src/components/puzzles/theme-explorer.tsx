"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { PuzzleThemeExplorerItem } from "@/modules/puzzles/types";

type Filter = "all" | "weakest" | "strongest" | "untried";

export function ThemeExplorer({
  items,
}: {
  items: PuzzleThemeExplorerItem[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let list = items.filter((item) => {
      if (filter === "untried" && item.user) return false;
      if ((filter === "weakest" || filter === "strongest") && !item.user) {
        return false;
      }
      if (!needle) return true;
      return `${item.label} ${item.description}`.toLowerCase().includes(needle);
    });
    if (filter === "weakest") {
      list = [...list].sort(
        (a, b) =>
          (a.user?.accuracy ?? 101) - (b.user?.accuracy ?? 101) ||
          (b.user?.attempts ?? 0) - (a.user?.attempts ?? 0),
      );
    } else if (filter === "strongest") {
      list = [...list].sort(
        (a, b) =>
          (b.user?.accuracy ?? -1) - (a.user?.accuracy ?? -1) ||
          (b.user?.attempts ?? 0) - (a.user?.attempts ?? 0),
      );
    }
    return list;
  }, [filter, items, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Search puzzle themes"
            placeholder="Search themes…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter themes">
          {(
            [
              ["all", "All themes"],
              ["weakest", "Weakest"],
              ["strongest", "Strongest"],
              ["untried", "Untried"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={filter === value ? "default" : "outline"}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
          No themes match the current search and filter.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <Card key={item.id} className="shadow-none">
              <CardHeader className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base">{item.label}</CardTitle>
                  <Badge variant="outline" className="shrink-0 tabular-nums">
                    {item.puzzleCount.toLocaleString()} puzzles
                  </Badge>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span>
                    Rating{" "}
                    {item.averageRating !== null
                      ? Math.round(item.averageRating)
                      : "—"}
                    {item.minRating !== null && item.maxRating !== null
                      ? ` (${item.minRating}–${item.maxRating})`
                      : ""}
                  </span>
                </div>
                {item.user ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span>
                        Your accuracy: <strong>{item.user.accuracy}%</strong>
                      </span>
                      <span className="text-muted-foreground">
                        {item.user.solvedAttempts}/{item.user.attempts} solved
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${item.user.accuracy}%` }}
                      />
                    </div>
                    {item.user.averageTimeSeconds !== null ? (
                      <p className="text-xs text-muted-foreground">
                        Average {item.user.averageTimeSeconds}s per attempt
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No attempts yet — try this theme to establish a baseline.
                  </p>
                )}
                <Button asChild size="sm" variant="outline">
                  <Link href={`/puzzles/train?mode=theme&theme=${item.id}`}>
                    <Target className="size-4" aria-hidden="true" />
                    Practice {item.label.toLowerCase()}
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
