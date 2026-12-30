"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  Play,
  Target,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LearningSessionEngine } from "@/components/learning/learning-session-engine";
import { LessonCompleteButton } from "@/components/academy/lesson-complete-button";
import { MasteryDots } from "@/components/academy/mastery-dots";
import { academyPracticeHref, academyTrackBase } from "@/components/academy/links";
import { getAcademyCategory } from "@/modules/academy/curriculum";
import { buildAcademyExampleSession } from "@/modules/learning/builders";
import { academyAccuracy, masteryLabel } from "@/modules/academy/progress";
import {
  ACADEMY_EVALUATION_LABELS,
  ACADEMY_EVALUATION_NOTES,
  ACADEMY_MASTERY_DESCRIPTION,
  ACADEMY_OBJECTIVE_LABELS,
  type AcademyLessonDetailView,
} from "@/modules/academy/types";
import { sideToMoveFromFen } from "@/modules/chess/game";
import { boardSideFromColor } from "@/modules/chess/orientation";

function formatDateTime(iso: string | null): string {
  if (!iso) return "Not practised yet";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function formatSeconds(seconds: number | null): string {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function AcademyLessonDetail({
  lesson,
}: {
  lesson: AcademyLessonDetailView;
}) {
  const { content, progress } = lesson;
  const base = academyTrackBase(lesson.track);
  const practiceHref = academyPracticeHref(lesson.track, content.slug);
  const category = getAcademyCategory(content.category);
  const exercise = content.exercise;
  const objectiveLabel =
    exercise.kind === "play-vs-engine"
      ? ACADEMY_OBJECTIVE_LABELS[exercise.objectiveType]
      : ACADEMY_EVALUATION_LABELS[exercise.evaluationKind];
  const accuracy = academyAccuracy(progress);
  const example = content.examples[0] ?? null;
  const userSide = useMemo(() => {
    if (exercise.kind === "play-vs-engine") {
      return boardSideFromColor(
        exercise.userSide ?? sideToMoveFromFen(exercise.fen),
      );
    }
    return boardSideFromColor(sideToMoveFromFen(exercise.fen));
  }, [exercise]);

  const definition = useMemo(() => {
    if (!example) return null;
    return buildAcademyExampleSession({
      lessonKey: `academy:${lesson.track}:${content.slug}`,
      lessonTitle: content.title,
      module: lesson.track,
      example,
      description: content.objective,
      hints: exercise.hints,
      includeIntroStep: true,
      userSide,
      sourceName: lesson.sourceName,
      sourceUrl: lesson.sourceUrl ?? undefined,
      sourceLicense: lesson.sourceLicense,
    });
  }, [
    content.objective,
    content.slug,
    content.title,
    example,
    exercise.hints,
    lesson.sourceLicense,
    lesson.sourceName,
    lesson.sourceUrl,
    lesson.track,
    userSide,
  ]);

  if (!definition) {
    return (
      <div className="flex h-[calc(100dvh-4rem)] items-center justify-center p-6">
        <div className="max-w-md space-y-3 rounded-xl border border-border bg-card p-6 text-center">
          <p className="font-medium">This lesson has no interactive example yet.</p>
          <p className="text-sm text-muted-foreground">{content.summary}</p>
          <Button asChild size="sm">
            <Link href={practiceHref}>
              <Play className="size-4" aria-hidden="true" />
              Open exercise
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const leading = (
    <Button
      asChild
      variant="ghost"
      size="icon-sm"
      className="shrink-0 rounded-xl"
      title={`Back to ${lesson.track === "middlegame" ? "Middlegame" : "Endgame"} Academy`}
    >
      <Link href={base} aria-label="Back to academy">
        <ArrowLeft className="size-4" aria-hidden="true" />
      </Link>
    </Button>
  );

  const headerActions = (
    <Button asChild size="sm" className="h-9 rounded-xl">
      <Link href={practiceHref}>
        <Play className="size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">
          {exercise.kind === "best-move" ? "Exercise" : "Practise vs engine"}
        </span>
      </Link>
    </Button>
  );

  const progressPanel = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline">{category?.label ?? content.category}</Badge>
        <Badge variant="outline">
          {content.level.charAt(0) + content.level.slice(1).toLowerCase()}
        </Badge>
        <Badge variant="outline" className="gap-1">
          <Clock className="size-3" aria-hidden="true" />
          {content.estimatedMinutes} min
        </Badge>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {content.summary}
      </p>
      <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">Lesson mastery</span>
          <MasteryDots mastery={progress.mastery} showLabel />
        </div>
        <p className="text-[0.68rem] text-muted-foreground">
          Mastery {masteryLabel(progress.mastery)} ({progress.mastery}/5)
        </p>
        <dl className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-md border border-border/70 p-2">
            <dt className="text-muted-foreground">Attempts</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{progress.attempts}</dd>
          </div>
          <div className="rounded-md border border-border/70 p-2">
            <dt className="text-muted-foreground">Correct</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{progress.correct}</dd>
          </div>
          <div className="rounded-md border border-border/70 p-2">
            <dt className="text-muted-foreground">Accuracy</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">
              {progress.attempts > 0 ? `${accuracy}%` : "—"}
            </dd>
          </div>
          <div className="rounded-md border border-border/70 p-2">
            <dt className="text-muted-foreground">Best time</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">
              {formatSeconds(progress.bestTimeSeconds)}
            </dd>
          </div>
        </dl>
        <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
          Last practised: {formatDateTime(progress.lastPracticedAt)}
        </p>
      </div>
      <LessonCompleteButton
        key={lesson.id}
        lessonId={lesson.id}
        completed={progress.completed}
        exerciseCompleted={progress.exerciseCompleted}
      />
    </div>
  );

  const extraPanels = [
    {
      id: "notes",
      label: "Lesson notes",
      description: content.summary,
      icon: <BookOpen className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-4 text-sm">
          <section className="space-y-1.5">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Target className="size-3.5 text-primary" aria-hidden="true" />
              Learning objective
            </h3>
            <p className="leading-relaxed">{content.objective}</p>
          </section>
          <section className="space-y-2 border-t border-border pt-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
              Explanation
            </h3>
            {content.explanation.split(/\n\n+/).map((paragraph, index) => (
              <p key={index} className="leading-relaxed">
                {paragraph}
              </p>
            ))}
          </section>
          <section className="space-y-2 border-t border-border pt-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <AlertTriangle className="size-3.5 text-primary" aria-hidden="true" />
              Common mistakes
            </h3>
            {content.commonMistakes.map((item, index) => (
              <div
                key={index}
                className="rounded-lg border border-border/70 bg-muted/20 p-2.5"
              >
                <p className="font-medium">{item.mistake}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {item.correction}
                </p>
              </div>
            ))}
          </section>
          <section className="space-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
            <h3 className="text-xs font-semibold uppercase tracking-wide">
              How mastery works
            </h3>
            <p className="leading-relaxed">{ACADEMY_MASTERY_DESCRIPTION}</p>
          </section>
        </div>
      ),
    },
    {
      id: "exercise",
      label: "Exercise",
      description: objectiveLabel,
      icon: <Play className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-3 text-sm">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {exercise.kind === "best-move"
                ? ACADEMY_EVALUATION_LABELS[exercise.evaluationKind]
                : ACADEMY_OBJECTIVE_LABELS[exercise.objectiveType]}
            </p>
            <p className="leading-relaxed">{exercise.prompt}</p>
            <p className="text-sm font-medium">{exercise.objective}</p>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {ACADEMY_EVALUATION_NOTES[exercise.evaluationKind]}
          </p>
          {exercise.planPoints.length > 0 ? (
            <ul className="space-y-1.5 border-t border-border pt-3">
              {exercise.planPoints.map((point, index) => (
                <li key={index} className="flex items-start gap-2 text-xs leading-relaxed">
                  <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <Button asChild size="sm" className="w-full">
            <Link href={practiceHref}>
              {exercise.kind === "best-move"
                ? "Open best-move exercise"
                : "Practise against Stockfish"}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      ),
    },
    {
      id: "source",
      label: "Source & attribution",
      description: "Where this lesson's positions come from",
      content: (
        <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
          <p>
            <span className="font-medium text-foreground">Source:</span>{" "}
            {lesson.sourceName}
          </p>
          {lesson.sourceUrl ? (
            <p>
              <span className="font-medium text-foreground">Reference:</span>{" "}
              <a
                href={lesson.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-primary underline-offset-4 hover:underline"
              >
                {lesson.sourceUrl}
              </a>
            </p>
          ) : null}
          <p>
            <span className="font-medium text-foreground">License:</span>{" "}
            {lesson.sourceLicense}
          </p>
          <p>
            <span className="font-medium text-foreground">Notes:</span>{" "}
            {lesson.sourceNotes}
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
