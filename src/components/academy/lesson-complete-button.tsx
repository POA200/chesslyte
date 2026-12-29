"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setAcademyLessonCompletedAction } from "@/server/actions/academy";

export interface LessonCompleteButtonProps {
  lessonId: string;
  completed: boolean;
  exerciseCompleted: boolean;
}

export function LessonCompleteButton({
  lessonId,
  completed,
  exerciseCompleted,
}: LessonCompleteButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [current, setCurrent] = useState(completed);
  const [error, setError] = useState<string | null>(null);


  if (exerciseCompleted) {
    return (
      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-sm font-medium text-success">
          <CheckCircle2 className="size-4" aria-hidden="true" />
          Completed by achieving the exercise objective
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Exercise completions stay completed. Keep practising the exercise to
          raise mastery toward 5.
        </p>
      </div>
    );
  }

  const handleToggle = () => {
    setError(null);
    const next = !current;
    startTransition(async () => {
      const result = await setAcademyLessonCompletedAction({
        lessonId,
        completed: next,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCurrent(result.data?.progress.completed ?? next);
      router.refresh();
    });
  };

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant={current ? "outline" : "default"}
        size="sm"
        className="w-full"
        onClick={handleToggle}
        disabled={isPending}
      >
        {current ? (
          <Circle className="size-4" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="size-4" aria-hidden="true" />
        )}
        {isPending
          ? "Saving…"
          : current
            ? "Mark lesson incomplete"
            : "Mark lesson complete"}
      </Button>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Manual completion records the lesson as studied. Completing the exercise
        objective is still required to earn exercise mastery.
      </p>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
