"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2, Search, Sparkles, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import type {
  AiExplanationStyle,
  AiReviewMoment,
} from "@/modules/ai-assistant/types";
import { AI_EXPLANATION_STYLES, AI_STYLE_LABELS } from "@/modules/ai-assistant/types";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceNarration } from "@/components/voice/use-voice-narration";
import { buildAiReviewNarration } from "@/modules/voice-coach/narration";
import type { GameHistorySummary } from "@/modules/multiplayer/types";
import {
  reviewGameAction,
  type GameReviewActionData,
  type GameReviewActionFailure,
} from "@/server/actions/ai";

type ReviewResult =
  | { ok: true; data: GameReviewActionData }
  | GameReviewActionFailure;

function classificationVariant(
  classification: AiReviewMoment["classification"],
): "default" | "secondary" | "outline" | "destructive" {
  if (classification === "blunder") return "destructive";
  if (classification === "mistake") return "default";
  if (classification === "inaccuracy") return "secondary";
  return "outline";
}

function MomentRow({ moment }: { moment: AiReviewMoment }) {
  return (
    <div className="rounded-xl border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          Move {moment.moveNumber} ({moment.color}) · {moment.san}
        </p>
        <Badge variant={classificationVariant(moment.classification)}>
          {moment.classification}
        </Badge>
      </div>
      <div className="mt-1.5 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
        <p>
          Engine best:{" "}
          <span className="font-mono text-foreground">
            {moment.bestMoveSan ?? moment.bestMoveUci ?? "—"}
          </span>
        </p>
        <p>
          Eval before → after (White POV):{" "}
          <span className="font-mono text-foreground">
            {moment.evalBeforeLabel} → {moment.evalAfterLabel}
          </span>
        </p>
        <p>
          Centipawn loss:{" "}
          <span className="font-mono text-foreground">{moment.lossCp ?? "—"}</span>
        </p>
        <p>
          Depth: <span className="font-mono text-foreground">{moment.depth}</span>
        </p>
      </div>
      {moment.pvSan.length > 0 ? (
        <p className="mt-1.5 font-mono text-xs text-muted-foreground">
          PV: {moment.pvSan.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

export function GameReviewWorkspace({
  games,
  initialStyle,
}: {
  games: GameHistorySummary[];
  initialStyle: AiExplanationStyle;
}) {
  const [gameId, setGameId] = useState(games[0]?.id ?? "");
  const [style, setStyle] = useState<AiExplanationStyle>(initialStyle);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const reviewNarration =
    result !== null && result.ok
      ? buildAiReviewNarration(result.data.reply.content)
      : null;
  const voice = useVoiceNarration(reviewNarration?.text ?? null, {
    key:
      result !== null && result.ok
        ? `ai-review:${result.data.conversationId}:${result.data.reply.id}`
        : undefined,
    context: "reviewing",
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!gameId || busy) return;
    setBusy(true);
    setRequestError(null);
    setResult(null);
    voice.stop();
    try {
      const response = await reviewGameAction({ gameId, style });
      setResult(response);
    } catch {
      setRequestError(
        "The review request failed before completion. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (games.length === 0) {
    return (
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">No completed games yet</CardTitle>
          <CardDescription>
            Completed multiplayer games appear here with verified PGN and moves.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/play/friend">Play a Friend</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/analysis">Open Analysis</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const engine =
    result === null
      ? null
      : result.ok
        ? result.data.engine
        : (result.engine ?? null);
  const openingName =
    result === null
      ? null
      : result.ok
        ? result.data.openingName
        : (result.openingName ?? null);
  const whiteName =
    result === null
      ? null
      : result.ok
        ? result.data.whiteName
        : (result.whiteName ?? null);
  const blackName =
    result === null
      ? null
      : result.ok
        ? result.data.blackName
        : (result.blackName ?? null);
  const resultText =
    result === null
      ? null
      : result.ok
        ? result.data.resultText
        : (result.resultText ?? null);
  const timeControl =
    result === null
      ? null
      : result.ok
        ? result.data.timeControlLabel
        : (result.timeControlLabel ?? null);

  return (
    <div className="space-y-5">
      <Card className="shadow-none">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <CardTitle className="text-base">Generate a game review</CardTitle>
            <VoiceCoachControl
              narrationText={reviewNarration?.text ?? null}
              context="reviewing"
            />
          </div>
          <CardDescription>
            Chesslyte runs real Stockfish analysis on the server first, then the AI
            explains the verified engine data. The AI never fabricates engine scores.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
              <div className="space-y-2">
                <Label htmlFor="review-game">Completed game</Label>
                <select
                  id="review-game"
                  value={gameId}
                  onChange={(event) => setGameId(event.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {games.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.whiteName} vs {game.blackName} — {game.resultLabel ?? "*"} ·{" "}
                      {game.timeControl.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="review-style">Explanation style</Label>
                <select
                  id="review-style"
                  value={style}
                  onChange={(event) =>
                    setStyle(event.target.value as AiExplanationStyle)
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {AI_EXPLANATION_STYLES.map((option) => (
                    <option key={option} value={option}>
                      {AI_STYLE_LABELS[option]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <Button type="submit" disabled={busy || !gameId}>
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="size-4" aria-hidden="true" />
              )}
              {busy ? "Analyzing with Stockfish…" : "Analyze & review game"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {busy ? (
        <Card className="shadow-none">
          <CardContent className="flex items-center gap-3 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Stockfish is analyzing critical moments on the server, then the AI tutor
            will explain the verified results. This can take a little while.
          </CardContent>
        </Card>
      ) : null}

      {requestError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {requestError}
        </div>
      ) : null}

      {result ? (
        <div className="space-y-4">
          {!result.ok ? (
            <div
              role="alert"
              className={
                result.engine
                  ? "rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100"
                  : "rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              }
            >
              <p className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  {result.error}
                  {result.engine
                    ? " The Stockfish analysis completed below and remains available."
                    : ""}
                </span>
              </p>
            </div>
          ) : (
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="size-4" aria-hidden="true" />
                  AI review
                </CardTitle>
                {/* The shared Voice Coach control above narrates this review. */}
                <CardDescription>{result.data.title}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                  {result.data.reply.content}
                </div>
                <p className="text-xs text-muted-foreground">
                  Model: {result.data.reply.model ?? "configured model"} · Saved in your
                  assistant history.{" "}
                  <Link href="/assistant" className="underline">
                    Open assistant
                  </Link>
                </p>
              </CardContent>
            </Card>
          )}

          {engine ? (
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-base">
                  Verified Stockfish analysis
                </CardTitle>
                <CardDescription>
                  {whiteName ?? "White"} vs {blackName ?? "Black"} ·{" "}
                  {resultText ?? "*"} · depth {engine.depth}
                  {openingName ? ` · ${openingName}` : ""}
                  {timeControl ? ` · ${timeControl}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {engine.note}
                </p>
                <div className="space-y-2">
                  {engine.moments.map((moment) => (
                    <MomentRow key={moment.ply} moment={moment} />
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
