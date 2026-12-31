"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  Layers,
  Play,
  Shield,
  Sparkles,
  Target,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LearningSessionEngine } from "@/components/learning/learning-session-engine";
import { MasteryDots } from "@/components/academy/mastery-dots";
import { masteryLabel } from "@/modules/academy/progress";
import { useAiContextPublisher } from "@/modules/ai-assistant/ui-context";
import {
  buildCheckmatePatternSession,
  CHECKMATE_EXERCISE_TYPE_LABELS,
  type CheckmatePatternDetailView,
} from "@/modules/checkmate-patterns";

const DIFFICULTY_LABELS = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
} as const;

function formatDateTime(iso: string | null): string {
  if (!iso) return "Not practised yet";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function CheckmatePatternDetail({
  pattern,
}: {
  pattern: CheckmatePatternDetailView;
}) {
  const definition = useMemo(
    () => buildCheckmatePatternSession(pattern),
    [pattern],
  );
  const aiContext = useMemo(
    () => ({
      lesson: {
        title: pattern.name,
        summary: `${pattern.tagline} ${pattern.description}`.slice(0, 600),
        category: "Checkmate patterns",
        keyPoints: [
          pattern.tacticalExplanation.slice(0, 220),
          pattern.pieceCoordination.slice(0, 220),
          pattern.whyDefenseFails.slice(0, 220),
        ],
      },
    }),
    [pattern],
  );
  useAiContextPublisher(`checkmate-pattern:${pattern.slug}`, aiContext);
  const primaryExercise =
    pattern.exercises.find((exercise) => exercise.type !== "identify-pattern") ??
    pattern.exercises[0];
  const practiceHref = primaryExercise
    ? `/learn/checkmate-patterns/practice?exercise=${primaryExercise.id}`
    : "/learn/checkmate-patterns/practice";

  const leading = (
    <Button
      asChild
      variant="ghost"
      size="icon-sm"
      className="shrink-0 rounded-xl"
      title="Back to Checkmate Academy"
    >
      <Link href="/learn/checkmate-patterns" aria-label="Back to Checkmate Academy">
        <ArrowLeft className="size-4" aria-hidden="true" />
      </Link>
    </Button>
  );

  const headerActions = (
    <Button asChild size="sm" className="h-9 rounded-xl">
      <Link href={practiceHref}>
        <Play className="size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Practise</span>
      </Link>
    </Button>
  );

  const progressPanel = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline">
          {DIFFICULTY_LABELS[pattern.difficulty]}
        </Badge>
        {pattern.kind === "attacking-motif" ? (
          <Badge
            variant="outline"
            className="gap-1 border-highlight/35 bg-highlight-soft text-highlight-foreground dark:text-highlight"
          >
            <Sparkles className="size-3" aria-hidden="true" />
            Attacking motif
          </Badge>
        ) : null}
        <Badge variant="outline" className="gap-1">
          <Clock className="size-3" aria-hidden="true" />
          {pattern.moves.length} {pattern.moves.length === 1 ? "move" : "moves"}
        </Badge>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {pattern.tagline}
      </p>
      <div className="space-y-1">
        <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
          Starting FEN
        </p>
        <code className="block break-all rounded-lg border border-border/70 bg-muted/30 px-2 py-1.5 font-mono text-[0.65rem] leading-relaxed">
          {pattern.startFen}
        </code>
      </div>
      {pattern.kind === "attacking-motif" ? (
        <p className="rounded-lg border border-highlight/30 bg-highlight-soft/50 p-2.5 text-xs leading-relaxed">
          This is an attacking sacrifice motif, not a guaranteed checkmate
          pattern. The demonstration shows the attacking idea; Black can often
          decline or defend accurately.
        </p>
      ) : null}
      <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">Pattern mastery</span>
          <MasteryDots mastery={pattern.progress.mastery} showLabel />
        </div>
        <p className="text-[0.68rem] text-muted-foreground">
          Mastery {masteryLabel(pattern.progress.mastery)} ({pattern.progress.mastery}/5)
        </p>
        <dl className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-md border border-border/70 p-2">
            <dt className="text-muted-foreground">Attempts</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">
              {pattern.progress.attempts}
            </dd>
          </div>
          <div className="rounded-md border border-border/70 p-2">
            <dt className="text-muted-foreground">Correct</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">
              {pattern.progress.correct}
            </dd>
          </div>
          <div className="rounded-md border border-border/70 p-2">
            <dt className="text-muted-foreground">Accuracy</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">
              {pattern.progress.attempts > 0
                ? `${pattern.progress.accuracy}%`
                : "—"}
            </dd>
          </div>
          <div className="rounded-md border border-border/70 p-2">
            <dt className="text-muted-foreground">Status</dt>
            <dd className="mt-0.5 font-semibold">
              {pattern.progress.completed ? "Completed" : "In progress"}
            </dd>
          </div>
        </dl>
        <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
          Last practised: {formatDateTime(pattern.progress.lastPracticedAt)}
        </p>
      </div>
      <Button asChild size="sm" className="w-full">
        <Link href={practiceHref}>
          <Target className="size-3.5" aria-hidden="true" />
          Practise this pattern
        </Link>
      </Button>
      <Button asChild size="sm" variant="outline" className="w-full">
        <Link href="/learn/checkmate-patterns/practice">
          Back to practice
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </Button>
    </div>
  );

  const extraPanels = [
    {
      id: "guide",
      label: "Pattern guide",
      description: pattern.tagline,
      icon: <BookOpen className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-4 text-sm">
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Overview
            </h3>
            <p className="leading-relaxed">{pattern.description}</p>
          </section>
          <section className="space-y-1.5 border-t border-border pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Tactical explanation
            </h3>
            <p className="leading-relaxed">{pattern.tacticalExplanation}</p>
          </section>
          <section className="space-y-1.5 border-t border-border pt-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Layers className="size-3.5 text-primary" aria-hidden="true" />
              Piece coordination
            </h3>
            <p className="leading-relaxed">{pattern.pieceCoordination}</p>
          </section>
          <section className="space-y-1.5 border-t border-border pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Starting FEN
            </h3>
            <code className="block break-all rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2 font-mono text-[0.68rem] leading-relaxed text-foreground">
              {pattern.startFen}
            </code>
          </section>
          <section className="space-y-1.5 border-t border-border pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Verified move sequence
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {pattern.moves.map((san, index) => (
                <Badge
                  key={`${san}-${index}`}
                  variant={index % 2 === 0 ? "default" : "outline"}
                  className="font-mono"
                >
                  {san}
                </Badge>
              ))}
            </div>
          </section>
        </div>
      ),
    },
    {
      id: "defense",
      label: "Defense & alternatives",
      description: "Why the defense fails and what else the defender can try",
      icon: <Shield className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-4 text-sm">
          <section className="space-y-1.5">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <AlertTriangle className="size-3.5 text-primary" aria-hidden="true" />
              Why the defense fails
            </h3>
            <p className="leading-relaxed">{pattern.whyDefenseFails}</p>
          </section>
          <section className="space-y-2 border-t border-border pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Alternative defensive attempts
            </h3>
            {pattern.alternativeDefenses.map((alternative, index) => (
              <div
                key={index}
                className="rounded-lg border border-border/70 bg-muted/20 p-2.5"
              >
                <p className="font-medium">{alternative.defense}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {alternative.refutation}
                </p>
              </div>
            ))}
          </section>
        </div>
      ),
    },
    {
      id: "practice",
      label: "Practice exercises",
      description: `${pattern.exercises.length} exercises for this pattern`,
      icon: <Target className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-2 text-sm">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Each exercise is validated against the verified move sequences.
            Attempts and accuracy are saved to your account.
          </p>
          {pattern.exercises.map((exercise) => (
            <Button
              key={exercise.id}
              asChild
              size="sm"
              variant="outline"
              className="h-auto w-full justify-between gap-2 py-2 text-left"
            >
              <Link
                href={`/learn/checkmate-patterns/practice?exercise=${exercise.id}`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {exercise.title}
                  </span>
                  <span className="block text-[0.68rem] font-normal text-muted-foreground">
                    {CHECKMATE_EXERCISE_TYPE_LABELS[exercise.type]}
                  </span>
                </span>
                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
          ))}
        </div>
      ),
    },
    {
      id: "source",
      label: "Source & attribution",
      description: "Where this lesson's position comes from",
      icon: <BookOpen className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
          <p>
            <span className="font-medium text-foreground">Source:</span>{" "}
            {pattern.sourceName}
          </p>
          {pattern.sourceUrl ? (
            <p>
              <span className="font-medium text-foreground">Reference:</span>{" "}
              <a
                href={pattern.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-primary underline-offset-4 hover:underline"
              >
                {pattern.sourceUrl}
              </a>
            </p>
          ) : null}
          <p>
            <span className="font-medium text-foreground">License:</span>{" "}
            {pattern.sourceLicense}
          </p>
          <p>
            <span className="font-medium text-foreground">Notes:</span>{" "}
            {pattern.sourceNotes}
          </p>
        </div>
      ),
    },
  ];

  return (
    <LearningSessionEngine
      definition={definition}
      leading={leading}
      headerActions={headerActions}
      sidePanelExtra={progressPanel}
      extraPanels={extraPanels}
    />
  );
}
