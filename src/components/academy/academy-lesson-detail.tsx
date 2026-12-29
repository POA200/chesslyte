import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Play,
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
import { AnnotatedExampleBoard } from "@/components/academy/annotated-example-board";
import { LessonCompleteButton } from "@/components/academy/lesson-complete-button";
import { MasteryDots } from "@/components/academy/mastery-dots";
import { academyPracticeHref, academyTrackBase } from "@/components/academy/links";
import { getAcademyCategory } from "@/modules/academy/curriculum";
import { academyAccuracy, masteryLabel } from "@/modules/academy/progress";
import {
  ACADEMY_EVALUATION_LABELS,
  ACADEMY_EVALUATION_NOTES,
  ACADEMY_MASTERY_DESCRIPTION,
  ACADEMY_OBJECTIVE_LABELS,
  type AcademyLessonDetailView,
} from "@/modules/academy/types";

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={base}
          className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to {lesson.track === "middlegame" ? "Middlegame Academy" : "Endgame Academy"}
        </Link>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{category?.label ?? content.category}</Badge>
          <Badge variant="outline">
            {content.level.charAt(0) + content.level.slice(1).toLowerCase()}
          </Badge>
          <Badge variant="outline" className="gap-1">
            <Clock className="size-3" aria-hidden="true" />
            {content.estimatedMinutes} min
          </Badge>
          {progress.completed ? (
            <Badge
              variant="outline"
              className="gap-1 border-success/25 bg-success-soft text-success"
            >
              <CheckCircle2 className="size-3" aria-hidden="true" />
              Completed
            </Badge>
          ) : null}
        </div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-[1.75rem]">
          {content.title}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground text-pretty sm:text-base">
          {content.summary}
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        <div className="min-w-0 space-y-5">
          <Card size="sm" className="border-primary/25 bg-primary/5 shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Target className="size-4 text-primary" aria-hidden="true" />
                Learning objective
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-foreground">{content.objective}</p>
            </CardContent>
          </Card>

          <Card size="sm" className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="size-4 text-primary" aria-hidden="true" />
                Explanation
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm leading-relaxed text-foreground">
                {content.explanation.split(/\n\n+/).map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </CardContent>
          </Card>

          <section aria-labelledby="examples-heading" className="space-y-3">
            <div className="space-y-1">
              <h2 id="examples-heading" className="font-heading text-lg font-semibold tracking-tight">
                Interactive example{content.examples.length > 1 ? "s" : ""}
              </h2>
              <p className="text-sm text-muted-foreground">
                Step through the annotated line, flip the board, or select any move
                to jump to that position.
              </p>
            </div>
            {content.examples.map((example, index) => (
              <AnnotatedExampleBoard
                key={`${content.slug}-example-${index}`}
                example={example}
                index={index}
              />
            ))}
          </section>

          <Card size="sm" className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="size-4 text-primary" aria-hidden="true" />
                Common mistakes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {content.commonMistakes.map((item, index) => (
                <div
                  key={index}
                  className="rounded-lg border border-border/70 bg-muted/20 p-3"
                >
                  <p className="text-sm font-medium text-foreground">{item.mistake}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {item.correction}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card size="sm" className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">Source &amp; attribution</CardTitle>
              <CardDescription>
                Positions are validated with chess.js before import; endgame drills
                are checked against Stockfish.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                <span className="font-medium">Source:</span> {lesson.sourceName}
              </p>
              {lesson.sourceUrl ? (
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">Reference:</span>
                  <a
                    href={lesson.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 break-all text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {lesson.sourceUrl}
                    <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                  </a>
                </p>
              ) : null}
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">License:</span>{" "}
                {lesson.sourceLicense}
              </p>
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Notes:</span>{" "}
                {lesson.sourceNotes}
              </p>
            </CardContent>
          </Card>
        </div>

        <aside className="min-w-0 space-y-4 xl:sticky xl:top-20">
          <Card size="sm" className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">Your progress</CardTitle>
              <CardDescription>
                Mastery {masteryLabel(progress.mastery)} ({progress.mastery}/5)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-2.5">
                <span className="text-sm font-medium">Mastery</span>
                <MasteryDots mastery={progress.mastery} showLabel />
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg border border-border/70 p-2.5">
                  <dt className="text-xs text-muted-foreground">Attempts</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {progress.attempts}
                  </dd>
                </div>
                <div className="rounded-lg border border-border/70 p-2.5">
                  <dt className="text-xs text-muted-foreground">Correct</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {progress.correct}
                  </dd>
                </div>
                <div className="rounded-lg border border-border/70 p-2.5">
                  <dt className="text-xs text-muted-foreground">Accuracy</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {progress.attempts > 0 ? `${accuracy}%` : "—"}
                  </dd>
                </div>
                <div className="rounded-lg border border-border/70 p-2.5">
                  <dt className="text-xs text-muted-foreground">Best time</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {formatSeconds(progress.bestTimeSeconds)}
                  </dd>
                </div>
              </dl>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Last practised: {formatDateTime(progress.lastPracticedAt)}
              </p>
              <div className="space-y-2 border-t border-border pt-3">
                <Button asChild className="w-full">
                  <Link href={practiceHref}>
                    <Play className="size-4" aria-hidden="true" />
                    {exercise.kind === "best-move"
                      ? "Start best-move exercise"
                      : "Practise against Stockfish"}
                  </Link>
                </Button>
                <LessonCompleteButton
                  key={lesson.id}
                  lessonId={lesson.id}
                  completed={progress.completed}
                  exerciseCompleted={progress.exerciseCompleted}
                />
              </div>
            </CardContent>
          </Card>

          <Card size="sm" className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">Exercise preview</CardTitle>
              <CardDescription>
                {exercise.kind === "best-move"
                  ? ACADEMY_EVALUATION_LABELS[exercise.evaluationKind]
                  : ACADEMY_OBJECTIVE_LABELS[exercise.objectiveType]}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <p className="text-sm leading-relaxed">{exercise.prompt}</p>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Goal: {objectiveLabel}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {ACADEMY_EVALUATION_NOTES[exercise.evaluationKind]}
              </p>
              <Button asChild size="sm" variant="outline" className="w-full">
                <Link href={practiceHref}>
                  {exercise.kind === "best-move"
                    ? "Open exercise board"
                    : "Open practice board"}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card size="sm" className="shadow-none">
            <CardContent className="space-y-2 text-xs leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">How mastery works</p>
              <p>{ACADEMY_MASTERY_DESCRIPTION}</p>
            </CardContent>
          </Card>
        </aside>
      </div>

      <nav
        aria-label="Lesson navigation"
        className="flex flex-col gap-2 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between"
      >
        {lesson.previous ? (
          <Button asChild variant="outline" className="justify-start sm:max-w-[45%]">
            <Link href={`${base}/${lesson.previous.slug}`}>
              <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{lesson.previous.title}</span>
            </Link>
          </Button>
        ) : (
          <span />
        )}
        {lesson.next ? (
          <Button asChild variant="outline" className="justify-end sm:max-w-[45%]">
            <Link href={`${base}/${lesson.next.slug}`}>
              <span className="truncate">{lesson.next.title}</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </nav>
    </div>
  );
}
