"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  Check,
  FilterX,
  Search,
  Star,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DIFFICULTY_LABELS,
  SIDE_LABELS,
  STYLE_LABELS,
} from "@/modules/openings/types";
import type { OpeningLibraryItem } from "@/modules/openings/view-types";

type KindFilter = "all" | "curated" | "reference";
type SortKey = "popularity" | "name" | "eco" | "family" | "variations";

const ALL = "all";

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="min-w-0 space-y-1">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full min-w-[8.5rem]" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function OpeningLibrary({ items }: { items: OpeningLibraryItem[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [side, setSide] = useState<string>(ALL);
  const [difficulty, setDifficulty] = useState<string>(ALL);
  const [style, setStyle] = useState<string>(ALL);
  const [family, setFamily] = useState<string>(ALL);
  const [eco, setEco] = useState<string>(ALL);
  const [sort, setSort] = useState<SortKey>("popularity");

  const families = useMemo(
    () => [...new Set(items.map((item) => item.family))].sort((a, b) => a.localeCompare(b)),
    [items],
  );
  const ecos = useMemo(
    () =>
      [...new Set(items.map((item) => item.ecoCode).filter((value): value is string => Boolean(value)))].sort(),
    [items],
  );
  const curatedCount = useMemo(() => items.filter((item) => item.isCurated).length, [items]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (kind === "curated" && !item.isCurated) return false;
      if (kind === "reference" && item.isCurated) return false;
      if (side !== ALL && item.side !== side) return false;
      if (difficulty !== ALL && item.difficulty !== difficulty) return false;
      if (style !== ALL && item.style !== style) return false;
      if (family !== ALL && item.family !== family) return false;
      if (eco !== ALL && item.ecoCode !== eco) return false;
      if (!needle) return true;
      return [
        item.name,
        item.family,
        item.ecoCode ?? "",
        item.description,
        item.recommendedSkill ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sort) {
        case "name":
          return a.name.localeCompare(b.name);
        case "eco":
          return (a.ecoCode ?? "ZZZ").localeCompare(b.ecoCode ?? "ZZZ") || a.name.localeCompare(b.name);
        case "family":
          return a.family.localeCompare(b.family) || a.name.localeCompare(b.name);
        case "variations":
          return b.referenceLineCount - a.referenceLineCount || b.variationCount - a.variationCount || a.name.localeCompare(b.name);
        case "popularity":
        default:
          if (a.popularity !== null && b.popularity !== null && a.popularity !== b.popularity) {
            return b.popularity - a.popularity;
          }
          if (a.popularity !== null && b.popularity === null) return -1;
          if (a.popularity === null && b.popularity !== null) return 1;
          return (
            Number(b.isCurated) - Number(a.isCurated) ||
            b.referenceLineCount - a.referenceLineCount ||
            a.name.localeCompare(b.name)
          );
      }
    });
    return sorted;
  }, [difficulty, eco, family, items, kind, query, side, sort, style]);

  const hasFilters =
    query.trim().length > 0 ||
    kind !== "all" ||
    side !== ALL ||
    difficulty !== ALL ||
    style !== ALL ||
    family !== ALL ||
    eco !== ALL;

  const resetFilters = () => {
    setQuery("");
    setKind("all");
    setSide(ALL);
    setDifficulty(ALL);
    setStyle(ALL);
    setFamily(ALL);
    setEco(ALL);
    setSort("popularity");
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="opening-search" className="text-xs font-medium text-muted-foreground">
            Search openings
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="opening-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, family, ECO code, or idea…"
              className="pl-9"
            />
          </div>
        </div>
        <FilterSelect
          label="Opening family"
          value={family}
          onChange={setFamily}
          options={[
            { value: ALL, label: "All families" },
            ...families.map((name) => ({ value: name, label: name })),
          ]}
        />
        <FilterSelect
          label="ECO code"
          value={eco}
          onChange={setEco}
          options={[
            { value: ALL, label: "All ECO codes" },
            ...ecos.map((code) => ({ value: code, label: code })),
          ]}
        />
        <FilterSelect
          label="Side"
          value={side}
          onChange={setSide}
          options={[
            { value: ALL, label: "White & Black" },
            { value: "WHITE", label: "White openings" },
            { value: "BLACK", label: "Black defences" },
          ]}
        />
        <FilterSelect
          label="Difficulty"
          value={difficulty}
          onChange={setDifficulty}
          options={[
            { value: ALL, label: "Any difficulty" },
            ...Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
        />
        <FilterSelect
          label="Playing style"
          value={style}
          onChange={setStyle}
          options={[
            { value: ALL, label: "Any style" },
            ...Object.entries(STYLE_LABELS).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
        />
        <FilterSelect
          label="Sort by"
          value={sort}
          onChange={(value) => setSort(value as SortKey)}
          options={[
            { value: "popularity", label: "Popularity" },
            { value: "name", label: "Name A–Z" },
            { value: "eco", label: "ECO code" },
            { value: "family", label: "Opening family" },
            { value: "variations", label: "Number of lines" },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "all", label: `All (${items.length})` },
              { value: "curated", label: `Curated guides (${curatedCount})` },
              { value: "reference", label: `Reference families (${items.length - curatedCount})` },
            ] as { value: KindFilter; label: string }[]
          ).map((option) => (
            <Button
              key={option.value}
              type="button"
              size="sm"
              variant={kind === option.value ? "default" : "outline"}
              onClick={() => setKind(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowUpDown className="size-3.5" aria-hidden="true" />
          Showing {filtered.length} of {items.length}
          {hasFilters ? (
            <Button type="button" variant="ghost" size="xs" onClick={resetFilters}>
              <FilterX className="size-3" aria-hidden="true" />
              Clear filters
            </Button>
          ) : null}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card className="shadow-none">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Search className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">No openings match these filters</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Try a broader search, another side, or clear the filters to see the full library.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
              Clear filters
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <Link
              key={item.id}
              href={`/learn/openings/${item.slug}`}
              className="group flex flex-col rounded-2xl bg-card p-5 ring-1 ring-foreground/10 transition-colors hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.ecoCode ? (
                      <Badge variant="secondary" className="font-mono text-[0.68rem]">
                        {item.ecoCode}
                      </Badge>
                    ) : null}
                    <Badge variant="outline" className="text-[0.68rem]">
                      {SIDE_LABELS[item.side]}
                    </Badge>
                    {!item.isCurated ? (
                      <Badge variant="outline" className="text-[0.68rem]">
                        Reference
                      </Badge>
                    ) : null}
                  </div>
                  <CardTitle className="font-heading text-base font-semibold tracking-tight">
                    {item.name}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">{item.family}</p>
                </div>
                <span className="flex shrink-0 items-center gap-1">
                  {item.favorite ? (
                    <Star className="size-4 fill-highlight text-highlight" aria-label="Favorite" />
                  ) : null}
                  {item.completed ? (
                    <Check className="size-4 text-primary" aria-label="Completed" />
                  ) : null}
                </span>
              </div>

              <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {item.difficulty ? (
                  <Badge variant={item.difficulty === "BEGINNER" ? "secondary" : "outline"} className="text-[0.68rem]">
                    {DIFFICULTY_LABELS[item.difficulty]}
                  </Badge>
                ) : null}
                {item.style ? (
                  <Badge variant="outline" className="text-[0.68rem]">
                    {STYLE_LABELS[item.style]}
                  </Badge>
                ) : null}
                {item.popularity !== null ? (
                  <Badge variant="outline" className="text-[0.68rem]">
                    Popularity {item.popularity}
                  </Badge>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                <span>
                  {item.isCurated
                    ? `${item.variationCount} lines · ${item.referenceLineCount} Lichess references`
                    : `${item.referenceLineCount} Lichess reference lines`}
                </span>
                <span className="font-medium text-primary transition-colors group-hover:text-primary/80">
                  Open guide →
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
