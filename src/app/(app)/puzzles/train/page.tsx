import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { PuzzlesNav } from "@/components/puzzles/puzzles-nav";
import { PuzzleTrainer } from "@/components/puzzles/puzzle-trainer";
import { isPuzzleCategoryId, getPuzzleCategory } from "@/modules/puzzles/categories";
import {
  PUZZLE_DIFFICULTIES,
  PUZZLE_MODE_LABELS,
  isPuzzleTrainingMode,
  type PuzzleSelectionResult,
  type PuzzleTrainingMode,
} from "@/modules/puzzles/types";
import { selectPuzzleForSession } from "@/server/db/queries/puzzles";
import { requireUser } from "@/server/auth/session";
import type { Difficulty } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Puzzle Trainer",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseOptionalRating(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(4000, Math.round(parsed)));
}

function isDifficulty(value: string | undefined): value is Difficulty {
  return Boolean(value && PUZZLE_DIFFICULTIES.includes(value as Difficulty));
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MODE_TABS: { mode: PuzzleTrainingMode; href: string; label: string }[] = [
  { mode: "rated", href: "/puzzles/train?mode=rated", label: "Rated" },
  { mode: "casual", href: "/puzzles/train?mode=casual", label: "Casual" },
  { mode: "daily", href: "/puzzles/train?mode=daily", label: "Daily" },
  { mode: "mistake", href: "/puzzles/train?mode=mistake", label: "Mistake review" },
  { mode: "solved", href: "/puzzles/train?mode=solved", label: "Previously solved" },
  { mode: "recommended", href: "/puzzles/train?mode=recommended", label: "Recommended" },
  { mode: "custom", href: "/puzzles/train?mode=custom&count=10", label: "Custom" },
];

export default async function PuzzleTrainPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;

  const rawMode = firstParam(params.mode);
  const mode: PuzzleTrainingMode =
    rawMode && isPuzzleTrainingMode(rawMode) ? rawMode : "rated";
  const rawTheme = firstParam(params.theme);
  const theme =
    rawTheme && isPuzzleCategoryId(rawTheme) ? rawTheme : null;
  const rawDifficulty = firstParam(params.difficulty);
  const difficulty = isDifficulty(rawDifficulty) ? rawDifficulty : null;
  const ratingMinRaw = parseOptionalRating(firstParam(params.ratingMin));
  const ratingMaxRaw = parseOptionalRating(firstParam(params.ratingMax));
  const ratingMin =
    ratingMinRaw !== null && ratingMaxRaw !== null && ratingMinRaw > ratingMaxRaw
      ? ratingMaxRaw
      : ratingMinRaw;
  const ratingMax =
    ratingMinRaw !== null && ratingMaxRaw !== null && ratingMinRaw > ratingMaxRaw
      ? ratingMinRaw
      : ratingMaxRaw;
  const rawCount = firstParam(params.count);
  const parsedCount = rawCount ? Number(rawCount) : NaN;
  const count =
    mode === "custom"
      ? Number.isFinite(parsedCount) && parsedCount >= 1
        ? Math.min(100, Math.round(parsedCount))
        : 10
      : null;
  const rawPuzzleId = firstParam(params.puzzleId);
  const puzzleId =
    rawPuzzleId && UUID_PATTERN.test(rawPuzzleId) ? rawPuzzleId : null;

  const themeRelevant = mode === "theme" || mode === "custom";
  let selection: PuzzleSelectionResult;
  if (mode === "theme" && !theme) {
    selection = {
      puzzle: null,
      reason: "not-found",
      message:
        "Choose a tactical theme to start theme practice, or open a theme from the explorer.",
    };
  } else {
    selection = await selectPuzzleForSession({
      userId: user.id,
      mode,
      filters: {
        theme: themeRelevant ? theme : null,
        difficulty,
        ratingMin,
        ratingMax,
        puzzleId,
        excludeIds: [],
      },
    });
  }

  const focusLabels = (selection.focusThemes ?? [])
    .map((id) => getPuzzleCategory(id)?.label)
    .filter((label): label is string => Boolean(label));

  const trainerKey = JSON.stringify({
    mode,
    theme: themeRelevant ? theme : null,
    difficulty,
    ratingMin,
    ratingMax,
    count,
    puzzleId,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Puzzle trainer"
        description="Solve real, validated Lichess puzzles with automatic forced replies, hints, solution explanations, and persistent progress."
      />
      <PuzzlesNav />
      <nav
        aria-label="Puzzle training modes"
        className="flex flex-wrap items-center gap-1.5"
      >
        {MODE_TABS.map((tab) => (
          <Link
            key={tab.mode}
            href={tab.href}
            aria-current={mode === tab.mode ? "page" : undefined}
            className={cn(
              "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              mode === tab.mode
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        ))}
        <Link
          href="/puzzles/themes"
          className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Theme explorer
        </Link>
        {mode === "custom" ? (
          <Link
            href="/puzzles#custom-session"
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Edit custom filters
          </Link>
        ) : null}
      </nav>

      <PuzzleTrainer
        key={trainerKey}
        initialPuzzle={selection.puzzle}
        initialMessage={selection.message ?? null}
        mode={mode}
        filters={{
          theme: themeRelevant ? theme : null,
          difficulty,
          ratingMin,
          ratingMax,
          count,
          puzzleId,
        }}
        focusLabels={focusLabels}
      />
      <p className="text-xs text-muted-foreground">
        Mode: {PUZZLE_MODE_LABELS[mode]}
        {count ? ` · target ${count} puzzles` : ""}
        {puzzleId ? ` · specific puzzle selected from review` : ""}
      </p>
    </div>
  );
}
