"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BoardControls } from "@/components/chess/board-controls";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { cn } from "@/lib/utils";
import type {
  StyleAssessmentPageData,
  StyleProfileSummary,
} from "@/modules/chess-styles/types";
import { submitStyleAssessmentAnswerAction } from "@/server/actions/styles";
import { StyleProfileView } from "./style-profile-view";

export function StyleAssessmentWorkspace({
  data,
}: {
  data: StyleAssessmentPageData;
}) {
  // Remount when a retake creates a new session so local answers/profile state
  // never leaks from the previous attempt.
  return (
    <StyleAssessmentWorkspaceContent
      key={data.sessionId ?? "no-session"}
      data={data}
    />
  );
}

function StyleAssessmentWorkspaceContent({
  data,
}: {
  data: StyleAssessmentPageData;
}) {
  const router = useRouter();
  const initialAnswers = useMemo(() => {
    const map: Record<string, string> = {};
    for (const answer of data.answers) {
      map[answer.exerciseSlug] = answer.choiceId;
    }
    return map;
  }, [data.answers]);
  const exercises = data.exercises;
  const [answers, setAnswers] = useState<Record<string, string>>(initialAnswers);
  const firstUnanswered = exercises.findIndex(
    (exercise) => !initialAnswers[exercise.slug],
  );
  const [currentIndex, setCurrentIndex] = useState(
    firstUnanswered >= 0 ? firstUnanswered : 0,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localProfile, setLocalProfile] = useState<StyleProfileSummary | null>(
    null,
  );
  const current = exercises[currentIndex];
  const orientationState = useBoardOrientation(
    current?.userSide === "BLACK" ? "black" : "white",
  );

  if (localProfile ?? (data.completed ? data.profile : null)) {
    return (
      <StyleProfileView
        profile={(localProfile ?? data.profile)!}
        completedAt={null}
        showRetake
        onRetakeSuccess={() => setLocalProfile(null)}
      />
    );
  }

  if (exercises.length === 0 || !data.sessionId || !current) {
    return (
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="size-5 text-primary" aria-hidden="true" />
            Assessment unavailable
          </CardTitle>
          <CardDescription>
            The style assessment exercises have not been imported yet. Run{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              npm run content:import
            </code>{" "}
            to load the validated content.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const answeredCount = exercises.filter(
    (exercise) => Boolean(answers[exercise.slug]),
  ).length;
  const selectedChoice = answers[current.slug] ?? null;

  const handleAnswer = async (choiceId: string) => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await submitStyleAssessmentAnswerAction({
        sessionId: data.sessionId!,
        exerciseSlug: current.slug,
        choiceId,
      });
      if (!result.ok) {
        setError(result.error);
        setSubmitting(false);
        return;
      }
      const { completed, profile } = result.data ?? {};
      setAnswers((previous) => ({ ...previous, [current.slug]: choiceId }));
      setSubmitting(false);
      if (completed) {
        toast.success("Assessment complete — here are your playing tendencies.");
        if (profile) {
          setLocalProfile(profile);
        }
        router.refresh();
        return;
      }
      toast.success("Answer recorded.");
      // Move to the next unanswered question after the current one.
      for (let offset = 1; offset <= exercises.length; offset += 1) {
        const candidate = (currentIndex + offset) % exercises.length;
        if (!answers[exercises[candidate].slug]) {
          setCurrentIndex(candidate);
          break;
        }
      }
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : "Could not record your answer. Please try again.",
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="shadow-none">
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="size-4 text-primary" aria-hidden="true" />
              <p className="text-sm font-medium">
                Question {currentIndex + 1} of {exercises.length}
              </p>
              <Badge variant="outline" className="text-[0.65rem]">
                {answeredCount} answered
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Optional · no right or wrong answers
            </p>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{
                width: `${Math.round((answeredCount / exercises.length) * 100)}%`,
              }}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {exercises.map((exercise, index) => {
              const answered = Boolean(answers[exercise.slug]);
              const active = index === currentIndex;
              return (
                <button
                  key={exercise.slug}
                  type="button"
                  onClick={() => setCurrentIndex(index)}
                  aria-label={`Question ${index + 1}${answered ? " (answered)" : ""}`}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : answered
                        ? "border-success/40 bg-success-soft text-success"
                        : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  {answered && !active ? (
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="shadow-none">
          <CardHeader>
            <div className="space-y-1">
              <CardTitle className="text-base">{current.title}</CardTitle>
              <CardDescription className="leading-relaxed">
                {current.prompt}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="mx-auto w-full max-w-[30rem] space-y-3">
              <ChessBoardView
                fen={current.fen}
                orientation={orientationState.orientation}
                interactive={false}
                boardTheme="forest"
                showAnimations
              />
              <BoardControls
                orientation={orientationState.orientation}
                isManualOrientation={orientationState.isManual}
                onFlip={orientationState.flip}
                onReturnToAutoOrientation={orientationState.resetToAuto}
              />
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-2.5 text-xs leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <p>
                These results describe playing tendencies suggested by your
                choices, not fixed labels or judgments about your personality.
                You can change an answer before finishing or retake the
                assessment later.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base">What would you choose?</CardTitle>
            <CardDescription>
              Pick the move or plan that feels most natural to you. Every choice
              is recorded as a real response and contributes to your tendency
              profile.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {current.choices.map((choice) => {
              const selected = selectedChoice === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => void handleAnswer(choice.id)}
                  disabled={submitting}
                  aria-pressed={selected}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-70",
                    selected
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "border-border hover:bg-muted/40",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                      selected
                        ? "border-primary bg-primary"
                        : "border-muted-foreground/40",
                    )}
                    aria-hidden="true"
                  >
                    {selected ? (
                      <span className="size-1.5 rounded-full bg-primary-foreground" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block text-sm font-medium">
                      {choice.label}
                    </span>
                    <span className="block text-xs leading-relaxed text-muted-foreground">
                      {choice.description}
                    </span>
                  </span>
                </button>
              );
            })}
            {error ? (
              <p
                role="alert"
                className="rounded-lg border border-destructive/35 bg-destructive/5 p-2.5 text-xs text-destructive"
              >
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setCurrentIndex((index) =>
                    index <= 0 ? exercises.length - 1 : index - 1,
                  )
                }
                disabled={submitting}
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Previous
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setCurrentIndex((index) =>
                    index >= exercises.length - 1 ? 0 : index + 1,
                  )
                }
                disabled={submitting}
              >
                Next
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
            <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
              You can also{" "}
              <Link
                href="/learn/chess-styles"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                skip the assessment
              </Link>{" "}
              and explore the style lessons directly. The assessment is optional.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
