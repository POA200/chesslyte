"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { LearningSessionEngine } from "@/components/learning/learning-session-engine";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { useWorkspaceEvaluation } from "@/hooks/use-workspace-evaluation";
import type { BoardAnnotations } from "@/modules/chess/annotations";
import type { MoveInput } from "@/modules/chess/game";
import { recordTrapResultAction } from "@/server/actions/traps";
import { splitSanLine } from "@/modules/openings/content-parse";
import { describeAttemptSan, moveInputsEqual } from "@/modules/openings/session";
import {
  buildTrapDefensePlan,
  buildTrapFramesForContent,
  formatTrapMoveNumber,
  type TrapFrame,
} from "@/modules/openings/traps";
import {
  DIFFICULTY_LABELS,
  SIDE_LABELS,
  type TrapSide,
} from "@/modules/openings/types";
import type { TrapDetailView } from "@/modules/openings/view-types";
import { buildTrapSession } from "@/modules/learning/builders";
import { cn } from "@/lib/utils";

interface TrapProgressState {
  learnCompleted: boolean;
  practiceCompleted: boolean;
  defenseCompleted: boolean;
  attempts: number;
  correct: number;
}

function TrapMoveText({
  moves,
  className,
}: {
  moves: readonly string[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-x-2 gap-y-1 font-mono text-sm", className)}>
      {moves.map((san, index) => (
        <span
          key={`${index}-${san}`}
          className={index % 2 === 0 ? "text-foreground" : "text-muted-foreground"}
        >
          {index % 2 === 0 ? `${Math.floor(index / 2) + 1}.` : ""}
          {san}
        </span>
      ))}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    if (!navigator.clipboard?.writeText) {
      toast.error("Clipboard is not available in this browser.");
      return;
    }
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true);
        toast.success(`${label} copied`);
        setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => toast.error("Could not copy to the clipboard."));
  };
  return (
    <Button type="button" variant="outline" size="xs" onClick={handleCopy}>
      {copied ? (
        <Check className="size-3" aria-hidden="true" />
      ) : (
        <Copy className="size-3" aria-hidden="true" />
      )}
      {copied ? "Copied" : `Copy ${label}`}
    </Button>
  );
}

interface EscapedFrame {
  fen: string;
  san: string;
  moveNumber: number;
  ply: number;
  color: "white" | "black";
  input: MoveInput;
}

const noop = () => undefined;

function TrapDefenseWorkspace({
  trap,
  frames,
  defensePlan,
  progress,
  onResult,
  onBack,
}: {
  trap: TrapDetailView;
  frames: TrapFrame[];
  defensePlan: ReturnType<typeof buildTrapDefensePlan>;
  progress: TrapProgressState;
  onResult: (mode: "defense", success: boolean) => Promise<boolean>;
  onBack: () => void;
}) {
  const victimSide = defensePlan.victimSide;
  const initialDefensePly = useMemo(() => {
    let cursor = 0;
    while (cursor < frames.length && frames[cursor].side !== victimSide) {
      cursor += 1;
    }
    return cursor;
  }, [frames, victimSide]);
  const [localPly, setLocalPly] = useState(initialDefensePly);
  const orientation = useBoardOrientation(
    victimSide === "WHITE" ? "white" : "black",
  );
  const [status, setStatus] = useState<"waiting" | "escaped" | "trapped">(
    "waiting",
  );
  const [escapedFrame, setEscapedFrame] = useState<EscapedFrame | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "error" | "info" | "success";
    text: string;
  } | null>(null);
  const [hintVisible, setHintVisible] = useState(false);
  const recordedRef = useRef(false);

  const currentFen = escapedFrame
    ? escapedFrame.fen
    : localPly === 0
      ? trap.startingFen
      : (frames[localPly - 1]?.fenAfter ?? trap.startingFen);
  const expectedTrapFrame =
    localPly < frames.length ? (frames[localPly] ?? null) : null;
  const waitingForUser =
    status === "waiting" &&
    Boolean(expectedTrapFrame) &&
    expectedTrapFrame?.side === victimSide;
  const lastFrame = localPly > 0 ? (frames[localPly - 1] ?? null) : null;
  const atCriticalMoment = expectedTrapFrame?.ply === trap.criticalMistakePly;
  const evaluation = useWorkspaceEvaluation({ fen: currentFen });

  const recordOutcome = async (success: boolean) => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    const ok = await onResult("defense", success);
    if (!ok) recordedRef.current = false;
  };

  const resetDefense = () => {
    setLocalPly(initialDefensePly);
    setStatus("waiting");
    setEscapedFrame(null);
    setFeedback(null);
    setHintVisible(false);
    recordedRef.current = false;
  };

  const handleMove = (input: MoveInput): boolean => {
    if (!waitingForUser || !expectedTrapFrame) return false;
    if (moveInputsEqual(input, expectedTrapFrame.input)) {
      if (expectedTrapFrame.ply === trap.criticalMistakePly) {
        setLocalPly(frames.length);
        setStatus("trapped");
        setHintVisible(false);
        setFeedback({
          kind: "error",
          text: `You fell for the trap! ${trap.criticalMistake}`,
        });
        void recordOutcome(false);
        return true;
      }
      let cursor = localPly + 1;
      while (cursor < frames.length && frames[cursor].side !== victimSide) {
        cursor += 1;
      }
      setLocalPly(cursor);
      setHintVisible(false);
      setFeedback({
        kind: "info",
        text: "You followed the trap line. Stay alert and find a safe deviation before or at the critical moment.",
      });
      return true;
    }

    let fenAfter = currentFen;
    let san = describeAttemptSan(currentFen, input);
    try {
      const chess = new Chess(currentFen);
      const move = chess.move({
        from: input.from,
        to: input.to,
        promotion:
          input.promotion === "queen"
            ? "q"
            : input.promotion === "rook"
              ? "r"
              : input.promotion === "bishop"
                ? "b"
                : input.promotion === "knight"
                  ? "n"
                  : undefined,
      });
      fenAfter = chess.fen();
      san = move.san;
    } catch {
      return false;
    }
    const documentedSafe =
      expectedTrapFrame.ply === defensePlan.safeDefensePly &&
      moveInputsEqual(input, defensePlan.safeDefenseInput);
    const escaped: EscapedFrame = {
      fen: fenAfter,
      san,
      moveNumber: expectedTrapFrame.moveNumber,
      ply: expectedTrapFrame.ply,
      color: victimSide === "WHITE" ? "white" : "black",
      input,
    };
    setEscapedFrame(escaped);
    setStatus("escaped");
    setHintVisible(false);
    const message = documentedSafe
      ? `You found the documented safe defence: ${san}! ${trap.defensiveContinuation}`
      : expectedTrapFrame.ply === trap.criticalMistakePly
        ? `You avoided ${trap.title} with ${san}! The documented safe defence is ${defensePlan.safeDefenseSan}. ${trap.defensiveContinuation}`
        : `You stepped off the trap line with ${san} before the critical moment, so ${trap.title} is not sprung. The documented safe defence at the key moment is ${defensePlan.safeDefenseSan}.`;
    setFeedback({ kind: "success", text: message });
    void recordOutcome(true);
    return true;
  };

  const annotations = useMemo<BoardAnnotations>(() => {
    const result: BoardAnnotations = {};
    if (hintVisible && expectedTrapFrame && atCriticalMoment) {
      result.arrows = [
        {
          from: defensePlan.safeDefenseInput.from,
          to: defensePlan.safeDefenseInput.to,
          color: "#1f7a4d",
        },
      ];
      result.highlights = [
        { square: defensePlan.safeDefenseInput.from, color: "#facc15", opacity: 0.32 },
        { square: defensePlan.safeDefenseInput.to, color: "#22c55e", opacity: 0.32 },
      ];
    }
    return result;
  }, [atCriticalMoment, defensePlan, expectedTrapFrame, hintVisible]);

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-semibold">
          {status === "escaped"
            ? "Trap avoided!"
            : status === "trapped"
              ? "You fell for the trap"
              : atCriticalMoment
                ? "Critical moment — find a move that avoids the trap"
                : `Defend as ${SIDE_LABELS[victimSide]}`}
        </p>
        <Badge variant="outline" className="shrink-0">
          {progress.defenseCompleted ? "Defense completed" : `Move ${expectedTrapFrame?.moveNumber ?? "—"}`}
        </Badge>
      </div>
      <p
        role={feedback?.kind === "error" ? "alert" : "status"}
        className={cn(
          "line-clamp-2 text-xs leading-relaxed",
          feedback?.kind === "error"
            ? "text-destructive"
            : feedback?.kind === "success"
              ? "text-success"
              : "text-muted-foreground",
        )}
      >
        {feedback?.text ??
          "Play as the defending side. Follow the trap line or deviate with a legal move to avoid the trap."}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={() => {
            if (atCriticalMoment) {
              setHintVisible(true);
              setFeedback({
                kind: "info",
                text: `Hint: the documented safe defence is ${defensePlan.safeDefenseSan} (${defensePlan.safeDefenseInput.from} → ${defensePlan.safeDefenseInput.to}).`,
              });
            } else {
              setHintVisible(false);
              setFeedback({
                kind: "info",
                text: `Hint: the critical mistake happens on ply ${trap.criticalMistakePly}. Step off the trap line with a different legal move at any point.`,
              });
            }
          }}
          disabled={status !== "waiting"}
        >
          <Lightbulb className="size-3.5" aria-hidden="true" />
          Hint
        </Button>
        <Button type="button" size="xs" variant="ghost" onClick={resetDefense}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Restart
        </Button>
        <Button type="button" size="xs" variant="ghost" onClick={onBack}>
          <BookOpen className="size-3.5" aria-hidden="true" />
          Lesson modes
        </Button>
      </div>
    </div>
  );

  const sidePanel = (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline">You defend as {SIDE_LABELS[victimSide]}</Badge>
        {progress.defenseCompleted ? (
          <Badge variant="secondary">
            <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
            Defense completed
          </Badge>
        ) : null}
      </div>
      <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs leading-relaxed">
        <p className="font-medium text-foreground">Documented safe defence</p>
        <p className="mt-1 font-mono">{defensePlan.safeDefenseSan}</p>
        <p className="mt-2 text-muted-foreground">{trap.defensiveContinuation}</p>
      </div>
      <div className="rounded-lg border border-border/70 p-3 text-xs leading-relaxed">
        <p className="font-medium text-foreground">Trap critical mistake</p>
        <p className="mt-1 text-muted-foreground">{trap.criticalMistake}</p>
      </div>
      {status === "trapped" ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          {trap.punishment}
        </div>
      ) : null}
      {status === "escaped" && escapedFrame ? (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
          You escaped with <span className="font-mono font-medium">{escapedFrame.san}</span>.
        </div>
      ) : null}
    </div>
  );

  return (
    <UniversalChessWorkspace
      fen={currentFen}
      orientation={orientation.orientation}
      onFlip={orientation.flip}
      isManualOrientation={orientation.isManual}
      onReturnToAutoOrientation={orientation.resetToAuto}
      onMove={handleMove}
      interactive={waitingForUser}
      lastMove={
        escapedFrame
          ? { from: escapedFrame.input.from, to: escapedFrame.input.to }
          : lastFrame
            ? { from: lastFrame.input.from, to: lastFrame.input.to }
            : null
      }
      annotations={annotations}
      evaluation={evaluation}
      instruction={instruction}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-xl"
            onClick={onBack}
            aria-label="Back to trap lesson"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Button>
          <p className="truncate text-sm font-semibold">Defend: {trap.title}</p>
        </div>
      }
      controls={{
        currentPly: localPly,
        totalPlies: frames.length,
        onFirst: noop,
        onPrevious: noop,
        onNext: noop,
        onLast: noop,
        canGoPrevious: false,
        canGoNext: false,
        onReset: resetDefense,
        resetLabel: "Restart defense",
      }}
      sidePanel={sidePanel}
      sidePanelTitle="Defense workspace"
      panels={[
        {
          id: "defense",
          label: "Defense details",
          content: sidePanel,
        },
      ]}
    />
  );
}

export function TrapDetail({ trap }: { trap: TrapDetailView }) {
  const trapSide = (trap.side ?? "WHITE") as TrapSide;
  const [view, setView] = useState<"learn" | "defend">("learn");
  const [progress, setProgress] = useState<TrapProgressState>({
    learnCompleted: trap.learnCompleted,
    practiceCompleted: trap.practiceCompleted,
    defenseCompleted: trap.defenseCompleted,
    attempts: trap.attempts,
    correct: trap.correct,
  });

  const contentForPlans = useMemo(
    () => ({
      slug: trap.slug,
      moves: splitSanLine(trap.moves),
      defenseMoves: splitSanLine(trap.defenseMoves),
      criticalMistakePly: trap.criticalMistakePly,
      side: trapSide,
      moveExplanations: trap.moveExplanations,
    }),
    [
      trap.criticalMistakePly,
      trap.defenseMoves,
      trap.moves,
      trap.moveExplanations,
      trap.slug,
      trapSide,
    ],
  );
  const frames = useMemo(
    () => buildTrapFramesForContent(contentForPlans, trap.startingFen),
    [contentForPlans, trap.startingFen],
  );
  const defensePlan = useMemo(
    () => buildTrapDefensePlan(contentForPlans),
    [contentForPlans],
  );
  const definition = useMemo(
    () => buildTrapSession({ trap, includeIntroStep: true }),
    [trap],
  );

  const recordResult = useCallback(
    async (resultMode: "learn" | "practice" | "defense", success: boolean) => {
      const result = await recordTrapResultAction({
        trapId: trap.id,
        mode: resultMode,
        success,
      });
      if (!result.ok) {
        toast.error(result.error);
        return false;
      }
      setProgress((previous) => ({ ...previous, ...result.data }));
      return true;
    },
    [trap.id],
  );

  const handleLearningComplete = useCallback(
    (snapshot: { mode: string; completed: boolean }) => {
      if (!snapshot.completed) return;
      if (snapshot.mode === "training") {
        void recordResult("learn", true);
      } else if (snapshot.mode === "practice") {
        void recordResult("practice", true);
      }
    },
    [recordResult],
  );

  if (view === "defend") {
    return (
      <TrapDefenseWorkspace
        trap={trap}
        frames={frames}
        defensePlan={defensePlan}
        progress={progress}
        onResult={(mode, success) => recordResult(mode, success)}
        onBack={() => setView("learn")}
      />
    );
  }

  const criticalFrame = frames[trap.criticalMistakePly - 1];

  const leading = (
    <Button
      asChild
      variant="ghost"
      size="icon-sm"
      className="shrink-0 rounded-xl"
      title="Back to trap library"
    >
      <Link href="/learn/traps" aria-label="Back to trap library">
        <ArrowLeft className="size-4" aria-hidden="true" />
      </Link>
    </Button>
  );

  const headerActions = (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-9 rounded-xl"
      onClick={() => setView("defend")}
      title="Practise defending against the trap"
    >
      <ShieldCheck className="size-3.5" aria-hidden="true" />
      <span className="hidden sm:inline">Defend</span>
    </Button>
  );

  const progressPanel = (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        {trap.ecoCode ? (
          <Badge variant="secondary" className="font-mono">
            {trap.ecoCode}
          </Badge>
        ) : null}
        <Badge variant="outline">{SIDE_LABELS[trapSide]} sets the trap</Badge>
        <Badge variant="outline">{DIFFICULTY_LABELS[trap.difficulty]}</Badge>
        {trap.isVerified ? (
          <Badge
            variant="outline"
            className="border-primary/30 bg-primary/10 text-primary"
          >
            <ShieldCheck className="size-3" aria-hidden="true" />
            Verified line
          </Badge>
        ) : null}
      </div>
      <p className="leading-relaxed text-muted-foreground">{trap.description}</p>
      <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Trap progress
        </p>
        <div className="flex flex-wrap gap-1.5 text-xs">
          <Badge variant={progress.learnCompleted ? "secondary" : "outline"}>
            Learn {progress.learnCompleted ? "✓" : ""}
          </Badge>
          <Badge variant={progress.practiceCompleted ? "secondary" : "outline"}>
            Practice {progress.practiceCompleted ? "✓" : ""}
          </Badge>
          <Badge variant={progress.defenseCompleted ? "secondary" : "outline"}>
            Defense {progress.defenseCompleted ? "✓" : ""}
          </Badge>
        </div>
        <p className="text-[0.68rem] text-muted-foreground">
          {progress.attempts} attempts · {progress.correct} correct
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          onClick={() => setView("defend")}
        >
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          Defend against the trap
        </Button>
      </div>
      {trap.openingLabel ? (
        trap.openingSlug ? (
          <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs">
            <Link href={`/learn/openings/${trap.openingSlug}`}>
              <BookOpen className="size-3" aria-hidden="true" />
              {trap.openingLabel}
            </Link>
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">{trap.openingLabel}</p>
        )
      ) : null}
    </div>
  );

  const extraPanels = [
    {
      id: "trap-details",
      label: "Trap details",
      description: "Critical mistake, punishment, and defensive idea",
      icon: <Target className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-4 text-sm">
          <section className="space-y-1.5">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <ShieldAlert className="size-3.5 text-destructive" aria-hidden="true" />
              Critical mistake
            </h3>
            <p className="font-mono text-xs">
              {criticalFrame
                ? formatTrapMoveNumber(criticalFrame.ply, criticalFrame.san)
                : `Ply ${trap.criticalMistakePly}`}
            </p>
            <p className="leading-relaxed">{trap.criticalMistake}</p>
          </section>
          <section className="space-y-1.5 border-t border-border pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Tactical punishment
            </h3>
            <p className="leading-relaxed">{trap.punishment}</p>
          </section>
          <section className="space-y-1.5 border-t border-border pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Explanation
            </h3>
            <p className="leading-relaxed text-muted-foreground">{trap.explanation}</p>
          </section>
          <section className="space-y-1.5 border-t border-border pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Defensive continuation
            </h3>
            <p className="leading-relaxed text-muted-foreground">
              {trap.defensiveContinuation}
            </p>
            <p className="text-xs text-muted-foreground">
              Safe move at the critical moment:{" "}
              <span className="font-mono text-foreground">
                {defensePlan.safeDefenseSan}
              </span>
            </p>
          </section>
        </div>
      ),
    },
    {
      id: "trap-line",
      label: "Trap line & PGN",
      description: "Full move sequence, defense line, and PGN",
      icon: <BookOpen className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-4 text-sm">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Trap line
            </p>
            <TrapMoveText moves={splitSanLine(trap.moves)} />
            <div className="flex flex-wrap gap-2 pt-1">
              <CopyButton text={trap.pgn} label="PGN" />
              <CopyButton text={trap.moves} label="SAN moves" />
            </div>
          </div>
          <div className="space-y-1.5 border-t border-border pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Defensive line
            </p>
            <TrapMoveText moves={splitSanLine(trap.defenseMoves)} />
          </div>
          <div className="space-y-1.5 border-t border-border pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Exact PGN
            </p>
            <pre className="scrollbar-thin max-h-72 overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs leading-relaxed">
              {trap.pgn}
            </pre>
          </div>
        </div>
      ),
    },
    {
      id: "trap-source",
      label: "Source & attribution",
      description: "Where this verified trap line comes from",
      content: (
        <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
          {trap.sourceName ? (
            <p>
              Source:{" "}
              {trap.sourceUrl ? (
                <a
                  href={trap.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                >
                  {trap.sourceName}
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              ) : (
                trap.sourceName
              )}
            </p>
          ) : null}
          {trap.sourceLicense ? <p>License: {trap.sourceLicense}</p> : null}
          {trap.sourceNotes ? <p>{trap.sourceNotes}</p> : null}
          <p>
            Every move sequence and defensive line is validated for legality
            with chess.js, with Stockfish 19 Lite checking the tactical outcome
            where possible.
          </p>
        </div>
      ),
    },
  ];

  return (
    <LearningSessionEngine
      definition={definition}
      initialMode="training"
      leading={leading}
      headerActions={headerActions}
      sidePanelExtra={progressPanel}
      extraPanels={extraPanels}
      onComplete={handleLearningComplete}
    />
  );
}
