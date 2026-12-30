"use client";

import { BookOpen, Brain, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  LEARNING_MODES,
  LEARNING_MODE_META,
  type LearningMode,
} from "@/modules/learning/types";
import { cn } from "@/lib/utils";

export const LEARNING_MODE_ICONS = {
  training: BookOpen,
  practice: Target,
  mastery: Brain,
} as const;

export interface LearningModeSelectorProps {
  value: LearningMode | null;
  onChange: (mode: LearningMode) => void;
  variant?: "welcome" | "compact";
  disabled?: boolean;
  className?: string;
}

export function LearningModeSelector({
  value,
  onChange,
  variant = "welcome",
  disabled = false,
  className,
}: LearningModeSelectorProps) {
  if (variant === "compact") {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-0.5 rounded-xl border border-border bg-card p-0.5",
          className,
        )}
        role="group"
        aria-label="Learning mode"
      >
        {LEARNING_MODES.map((mode) => {
          const meta = LEARNING_MODE_META[mode];
          const Icon = LEARNING_MODE_ICONS[mode];
          const active = value === mode;
          return (
            <Button
              key={mode}
              type="button"
              variant={active ? "default" : "ghost"}
              size="xs"
              onClick={() => onChange(mode)}
              disabled={disabled}
              aria-pressed={active}
              title={`${meta.label}: ${meta.shortDescription}`}
              className="h-7 gap-1.5 rounded-lg px-2 text-xs"
            >
              <Icon className="size-3.5" aria-hidden="true" />
              <span>{meta.label}</span>
            </Button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex h-full flex-col justify-center gap-1.5 rounded-xl border border-border bg-card px-2 py-1.5 shadow-sm",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
          Choose a learning mode
        </p>
        <p className="hidden text-[0.65rem] text-muted-foreground sm:block">
          Switch anytime — your progress is kept
        </p>
      </div>
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Learning mode">
        {LEARNING_MODES.map((mode) => {
          const meta = LEARNING_MODE_META[mode];
          const Icon = LEARNING_MODE_ICONS[mode];
          const active = value === mode;
          return (
            <button
              key={mode}
              type="button"
              onClick={() => onChange(mode)}
              disabled={disabled}
              aria-pressed={active}
              title={`${meta.label}: ${meta.description}`}
              className={cn(
                "flex min-w-0 flex-col gap-0.5 rounded-lg border px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "border-primary bg-primary/10"
                  : "border-border bg-background hover:border-primary/40 hover:bg-muted/50",
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Icon className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                {meta.label}
              </span>
              <span className="line-clamp-2 text-[0.62rem] leading-snug text-muted-foreground sm:text-[0.68rem]">
                {meta.shortDescription}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
