"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Bot,
  Castle,
  Crown,
  LineChart,
  Puzzle,
  Swords,
  TriangleAlert,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  BOT_ACCENT_CLASSES,
  PRACTICE_BOTS,
  botStrengthPercent,
  type BotProfile,
} from "@/modules/practice/bots";

export type PlayerColorChoice = "white" | "black" | "random";

const COLOR_CHOICES: readonly { value: PlayerColorChoice; label: string }[] = [
  { value: "white", label: "White" },
  { value: "black", label: "Black" },
  { value: "random", label: "Random" },
];

interface PracticeTool {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

const PRACTICE_TOOLS: readonly PracticeTool[] = [
  {
    href: "/puzzles/train",
    title: "Puzzle trainer",
    description: "Rated tactics adapted to your puzzle rating.",
    icon: Puzzle,
  },
  {
    href: "/puzzles/rush",
    title: "Puzzle Rush",
    description: "Score as many puzzles as you can in three minutes.",
    icon: Zap,
  },
  {
    href: "/learn/openings/practice",
    title: "Opening practice",
    description: "Drill your repertoire with spaced repetition.",
    icon: BookOpen,
  },
  {
    href: "/learn/middlegame/practice",
    title: "Middlegame drills",
    description: "Best-move exercises and study-position sparring.",
    icon: Swords,
  },
  {
    href: "/learn/endgames/practice",
    title: "Endgame drills",
    description: "Play out endgames against Stockfish with objectives.",
    icon: Castle,
  },
  {
    href: "/learn/checkmate-patterns/practice",
    title: "Checkmate practice",
    description: "Find the mate in one to three moves.",
    icon: Crown,
  },
  {
    href: "/learn/traps",
    title: "Opening traps",
    description: "Learn the trap, find the punishment, and defend it.",
    icon: TriangleAlert,
  },
  {
    href: "/analysis",
    title: "Game analysis",
    description: "Review your games with Stockfish and best-move lines.",
    icon: LineChart,
  },
];

function BotCard({
  bot,
  onPlay,
}: {
  bot: BotProfile;
  onPlay: (bot: BotProfile) => void;
}) {
  const accent = BOT_ACCENT_CLASSES[bot.accent];
  return (
    <button
      type="button"
      onClick={() => onPlay(bot)}
      aria-label={`Play ${bot.name}, rated ${bot.elo} Elo`}
      className="group flex h-full flex-col gap-3 rounded-2xl bg-card p-4 text-left ring-1 ring-foreground/10 transition-all hover:-translate-y-0.5 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-2">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-11 items-center justify-center rounded-2xl text-sm font-semibold ring-1",
            accent.avatar,
          )}
        >
          {bot.initials}
        </span>
        <span
          className={cn(
            "inline-flex items-center rounded-full border px-2 py-0.5 text-[0.68rem] font-semibold tabular-nums",
            accent.badge,
          )}
        >
          {bot.elo} Elo
        </span>
      </div>
      <div className="space-y-0.5">
        <p className="font-heading text-base font-semibold tracking-tight">
          {bot.name}
        </p>
        <p className="text-[0.68rem] font-medium uppercase tracking-wide text-muted-foreground">
          {bot.tier}
        </p>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {bot.description}
      </p>
      <div className="mt-auto space-y-1.5 pt-1">
        <div className="flex items-center justify-between text-[0.68rem] text-muted-foreground">
          <span>Strength</span>
          <span className="tabular-nums">{bot.elo} Elo</span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full", accent.bar)}
            style={{ width: `${Math.max(8, botStrengthPercent(bot.elo))}%` }}
          />
        </div>
      </div>
      <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
        Play
        <ArrowRight
          className="size-3.5 transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>
    </button>
  );
}

export interface BotRosterProps {
  colorChoice: PlayerColorChoice;
  onColorChange: (choice: PlayerColorChoice) => void;
  onPlay: (bot: BotProfile) => void;
}

export function BotRoster({
  colorChoice,
  onColorChange,
  onPlay,
}: BotRosterProps) {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Practice"
        eyebrow={
          <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-primary">
            <Bot className="size-3.5" aria-hidden="true" />
            Practice hub
          </span>
        }
        description="Play Stockfish-powered bots rated from 400 to 2800 Elo, then sharpen a specific skill with focused drills. Bot games are casual: they do not change ratings, XP, or leaderboards."
      />

      <section aria-labelledby="bots-heading" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h2
              id="bots-heading"
              className="font-heading text-lg font-semibold tracking-tight"
            >
              Play a bot
            </h2>
            <p className="text-sm text-muted-foreground">
              Pick an opponent from 400 to 2800 Elo. Bots run locally in your
              browser with the bundled Stockfish engine.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Play as
            </span>
            <div
              className="inline-flex rounded-xl border border-border bg-card p-1 shadow-sm"
              role="group"
              aria-label="Choose your side"
            >
              {COLOR_CHOICES.map((choice) => {
                const active = colorChoice === choice.value;
                return (
                  <button
                    key={choice.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onColorChange(choice.value)}
                    className={cn(
                      "inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {PRACTICE_BOTS.map((bot) => (
            <BotCard key={bot.id} bot={bot} onPlay={onPlay} />
          ))}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Estimated ratings are approximate. Weaker bots search shallowly and
          sometimes choose a random legal move; stronger bots use
          Stockfish&apos;s strength cap to match their rating. On smaller screens
          bots think a little faster. While a bot is thinking you can queue a
          premove — choose Off, One move, or Multimove in preferences or in the
          game&apos;s actions panel.
        </p>
      </section>

      <section aria-labelledby="tools-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            id="tools-heading"
            className="font-heading text-lg font-semibold tracking-tight"
          >
            Train a specific skill
          </h2>
          <p className="text-sm text-muted-foreground">
            Focused practice tools that track your progress and feed your
            dashboard and coach recommendations.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PRACTICE_TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="group flex flex-col gap-2 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 transition-colors hover:ring-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-4.5" aria-hidden="true" />
                  </span>
                  <ArrowRight
                    className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </span>
                <span className="font-medium">{tool.title}</span>
                <span className="text-xs leading-relaxed text-muted-foreground">
                  {tool.description}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Bot className="size-4" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-medium">Want a human opponent?</p>
            <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
              Play a friend in a private real-time room, then review the game
              with Stockfish.
            </p>
          </div>
        </div>
        <Button asChild size="sm" variant="outline" className="shrink-0">
          <Link href="/play/friend">
            Play a Friend
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </section>
    </div>
  );
}
