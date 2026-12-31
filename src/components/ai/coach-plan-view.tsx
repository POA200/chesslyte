"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  AiStatusData,
  CoachPlan,
  CoachPlanRecommendation,
} from "@/modules/ai-assistant/types";
import { askAssistantAction } from "@/server/actions/ai";

const CATEGORY_LABELS: Record<CoachPlanRecommendation["category"], string> = {
  tactics: "Tactics",
  opening: "Opening",
  middlegame: "Middlegame",
  endgame: "Endgame",
  checkmate: "Checkmate",
  styles: "Chess styles",
  multiplayer: "Play",
};

export function CoachPlanView({
  plan,
  status,
}: {
  plan: CoachPlan;
  status: AiStatusData;
}) {
  const [explanation, setExplanation] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function askCoach() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await askAssistantAction({
        task: "training-recommendation",
        message: "What should I work on today?",
        style: status.settings.explanationStyle,
      });
      if (!result.ok || !result.data) {
        setError(result.ok ? "The assistant returned no response." : result.error);
        return;
      }
      setExplanation(result.data.reply.content);
    } catch {
      setError("Could not reach the AI assistant. Your training plan is still available.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            Today&apos;s training focus
            <Badge variant="secondary">{plan.level.toLowerCase()}</Badge>
          </CardTitle>
          <CardDescription>{plan.levelReason}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed">{plan.summary}</p>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Puzzle rating</p>
              <p className="text-xl font-semibold tabular-nums">
                {plan.stats.puzzleRating}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Puzzles solved</p>
              <p className="text-xl font-semibold tabular-nums">
                {plan.stats.puzzlesSolved}/{plan.stats.puzzlesAttempted}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Lessons done</p>
              <p className="text-xl font-semibold tabular-nums">
                {plan.stats.lessonsCompleted}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Games played</p>
              <p className="text-xl font-semibold tabular-nums">
                {plan.stats.gamesPlayed}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Top tendencies</p>
              <p className="text-xs leading-relaxed">
                {plan.stats.styleProfile.length > 0
                  ? plan.stats.styleProfile
                      .map((item) => `${item.styleName} ${item.share}%`)
                      .join(" · ")
                  : "Take the style assessment"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base">Recommended next steps</CardTitle>
            <CardDescription>
              Based on your recorded puzzles, lessons, games and optional style
              assessment tendencies.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {plan.recommendations.map((recommendation) => (
              <div
                key={recommendation.id}
                className="flex flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">
                      {CATEGORY_LABELS[recommendation.category]}
                    </Badge>
                    {recommendation.estimatedMinutes ? (
                      <span className="text-xs text-muted-foreground">
                        ~{recommendation.estimatedMinutes} min
                      </span>
                    ) : null}
                  </div>
                  <p className="font-medium">{recommendation.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {recommendation.reason}
                  </p>
                </div>
                <Button size="sm" asChild className="shrink-0">
                  <Link href={recommendation.href}>Open</Link>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">Weak tactical themes</CardTitle>
              <CardDescription>
                Only themes with at least two recorded attempts are listed.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {plan.weakTacticalThemes.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Not enough recorded puzzle attempts yet to identify weaker themes.
                  Solve a few more puzzles to populate this list.
                </p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {plan.weakTacticalThemes.map((theme) => (
                    <li
                      key={theme.theme}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                    >
                      <span>{theme.label}</span>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {theme.accuracy}% · {theme.solved}/{theme.attempts}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="size-4" aria-hidden="true" />
                AI explanation
              </CardTitle>
              <CardDescription>
                The plan above is computed directly from your recorded data; the AI
                only explains it.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {!status.configured ? (
                <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
                  AI explanations are not configured on this server. Your data-driven
                  plan above still works.{" "}
                  <Link href="/settings/ai" className="underline">
                    AI settings
                  </Link>
                </p>
              ) : !status.settings.enabled ? (
                <p className="text-sm text-muted-foreground">
                  AI assistance is turned off in your settings.{" "}
                  <Link href="/settings/ai" className="underline">
                    Re-enable it
                  </Link>{" "}
                  to ask the coach for a spoken explanation.
                </p>
              ) : (
                <Button type="button" onClick={() => void askCoach()} disabled={busy}>
                  {busy ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="size-4" aria-hidden="true" />
                  )}
                  {busy ? "Asking the coach…" : "Explain my plan"}
                </Button>
              )}
              {error ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {error}
                </p>
              ) : null}
              {explanation ? (
                <div className="whitespace-pre-wrap break-words rounded-xl border border-border bg-background p-3 text-sm leading-relaxed">
                  {explanation}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
