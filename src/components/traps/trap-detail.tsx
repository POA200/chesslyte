"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Target,
  Trophy,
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
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { recordTrapResultAction } from "@/server/actions/traps";
import type { MoveInput } from "@/modules/chess/game";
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
    <div className={`flex flex-wrap gap-x-2 gap-y-1 font-mono text-sm ${className ?? ""}`}>
      {moves.map((san, index) => (
        <span key={`${index}-${san}`} className={index % 2 === 0 ? "text-foreground" : "text-muted-foreground"}>
          {index % 2 === 0 ? `${Math.floor(index / 2) + 1}.` : ""}
          {san}
        </span>
      ))}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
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
      })
      .catch(() => toast.error("Could not copy to the clipboard."));
  };
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      onClick={handleCopy}
    >
      {copied ? (
        <Check className="size-3" aria-hidden="true" />
      ) : (
        <Copy className="size-3" aria-hidden="true" />
      )}
      {copied ? "Copied" : `Copy ${label}`}
    </Button>
  );
}

function LearnMode({
  trap,
  frames,
  progress,
  onComplete,
}: {
  trap: TrapDetailView;
  frames: TrapFrame[];
  progress: TrapProgressState;
  onComplete: () => Promise<boolean>;
}) {
  const [ply, setPly] = useState(0);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [playing, setPlaying] = useState(false);
  const [completing, setCompleting] = useState(false);
  const markedRef = useRef(false);

  const markComplete = useCallback(async () => {
    if (progress.learnCompleted || markedRef.current) return;
    markedRef.current = true;
    setCompleting(true);
    const ok = await onComplete();
    if (!ok) markedRef.current = false;
    setCompleting(false);
  }, [onComplete, progress.learnCompleted]);

  const goToPly = (next: number) => {
    const bounded = Math.max(0, Math.min(frames.length, next));
    setPly(bounded);
    if (bounded >= frames.length) {
      setPlaying(false);
      void markComplete();
    }
  };

  useEffect(() => {
    if (!playing || ply >= frames.length) return;
    const timer = setTimeout(() => {
      const next = Math.min(ply + 1, frames.length);
      setPly(next);
      if (next >= frames.length) {
        setPlaying(false);
        void markComplete();
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [frames.length, markComplete, playing, ply]);

  const currentFrame = ply > 0 ? frames[ply - 1] ?? null : null;
  const fen = ply === 0 ? trap.startingFen : currentFrame?.fenAfter ?? trap.startingFen;
  const historyEntries = useMemo<MoveHistoryEntry[]>(
    () =>
      frames.map((frame) => ({
        ply: frame.ply,
        moveNumber: frame.moveNumber,
        color: frame.color,
        san: frame.san,
        title: frame.explanation,
      })),
    [frames],
  );
  const arrow = currentFrame
    ? [
        {
          startSquare: currentFrame.input.from,
          endSquare: currentFrame.input.to,
          color: currentFrame.isCriticalMistake
            ? "#dc2626"
            : currentFrame.isPunishment
              ? "#1f7a4d"
              : "#64748b",
        },
      ]
    : undefined;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 space-y-4">
        <div className="mx-auto w-full max-w-[40rem]">
          <ChessBoardView
            fen={fen}
            orientation={orientation}
            interactive={false}
            lastMove={
              currentFrame
                ? { from: currentFrame.input.from, to: currentFrame.input.to }
                : null
            }
            arrows={arrow}
            boardTheme="forest"
            showAnimations
          />
        </div>
        <div className="mx-auto flex w-full max-w-[40rem] flex-wrap items-center gap-2">
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) => (value === "white" ? "black" : "white"))
            }
            onReset={() => {
              setPlaying(false);
              setPly(0);
            }}
            onFirst={() => {
              setPlaying(false);
              setPly(0);
            }}
            onPrevious={() => goToPly(ply - 1)}
            onNext={() => goToPly(ply + 1)}
            onLast={() => goToPly(frames.length)}
            canGoPrevious={ply > 0}
            canGoNext={ply < frames.length}
            className="flex-1"
          />
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (playing) {
                setPlaying(false);
                return;
              }
              if (ply >= frames.length) setPly(0);
              setPlaying(true);
            }}
          >
            {playing ? (
              <Pause className="size-3.5" aria-hidden="true" />
            ) : (
              <Play className="size-3.5" aria-hidden="true" />
            )}
            {playing ? "Pause" : "Play"}
          </Button>
        </div>
        <div className="mx-auto w-full max-w-[40rem] rounded-xl border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Trap moves
          </p>
          <MoveHistory
            entries={historyEntries}
            currentPly={ply}
            onSelectPly={(targetPly) => goToPly(targetPly)}
            emptyMessage="Step through the trap to see the moves."
            scrollClassName="max-h-44"
          />
        </div>
      </div>

      <aside className="min-w-0 space-y-4">
        <Card size="sm" className="shadow-none">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm">Learn the trap</CardTitle>
            <CardDescription className="text-xs">
              Step through the full line, one move at a time.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="outline">
                Move {ply} of {frames.length}
              </Badge>
              {progress.learnCompleted ? (
                <Badge variant="secondary">
                  <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
                  Learn completed
                </Badge>
              ) : null}
            </div>
            {ply === 0 ? (
              <p className="leading-relaxed text-muted-foreground">
                {trap.description} Press Play or step forward to watch the trap
                unfold with the tactical idea highlighted on the board.
              </p>
            ) : currentFrame ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="font-mono text-sm font-semibold">
                    {formatTrapMoveNumber(currentFrame.ply, currentFrame.san)}
                  </p>
                  {currentFrame.isCriticalMistake ? (
                    <Badge variant="destructive">Critical mistake</Badge>
                  ) : null}
                  {currentFrame.isPunishment ? (
                    <Badge className="bg-primary/10 text-primary">Punishment</Badge>
                  ) : null}
                  {currentFrame.isTrapSideMove ? (
                    <Badge variant="outline">
                      {SIDE_LABELS[currentFrame.side]} sets the trap
                    </Badge>
                  ) : null}
                </div>
                <p className="leading-relaxed">
                  {currentFrame.explanation || "Continues the trap line."}
                </p>
                {currentFrame.isCriticalMistake ? (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs leading-relaxed text-destructive">
                    {trap.criticalMistake}
                  </p>
                ) : null}
                {ply >= frames.length ? (
                  <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-xs leading-relaxed">
                    <p className="font-medium text-foreground">Outcome</p>
                    <p>{trap.punishment}</p>
                    <p className="text-muted-foreground">{trap.explanation}</p>
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {!progress.learnCompleted ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={completing}
                  onClick={() => void markComplete()}
                >
                  {completing ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  )}
                  Mark learn complete
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPlaying(false);
                  setPly(0);
                }}
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Restart
              </Button>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

function PracticeMode({
  trap,
  frames,
  trapSide,
  progress,
  onResult,
}: {
  trap: TrapDetailView;
  frames: TrapFrame[];
  trapSide: TrapSide;
  progress: TrapProgressState;
  onResult: (mode: "practice", success: boolean) => Promise<boolean>;
}) {
  const [localPly, setLocalPly] = useState(trap.criticalMistakePly);
  const [orientation, setOrientation] = useState<"white" | "black">(
    trapSide === "BLACK" ? "black" : "white",
  );
  const [status, setStatus] = useState<"waiting" | "complete" | "failed">("waiting");
  const [feedback, setFeedback] = useState<{
    kind: "error" | "info" | "success";
    text: string;
  } | null>(null);
  const [wrongCount, setWrongCount] = useState(0);
  const [hintVisible, setHintVisible] = useState(false);
  const recordedRef = useRef(false);

  const currentFen =
    localPly === 0 ? trap.startingFen : frames[localPly - 1]?.fenAfter ?? trap.startingFen;
  const currentFrame = localPly < frames.length ? frames[localPly] ?? null : null;
  const waitingForUser =
    status === "waiting" && Boolean(currentFrame) && currentFrame?.side === trapSide;
  const lastFrame = localPly > 0 ? frames[localPly - 1] ?? null : null;

  const recordOutcome = async (success: boolean) => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    const ok = await onResult("practice", success);
    if (!ok) recordedRef.current = false;
  };

  const resetPractice = () => {
    setLocalPly(trap.criticalMistakePly);
    setStatus("waiting");
    setFeedback(null);
    setWrongCount(0);
    setHintVisible(false);
    recordedRef.current = false;
    setOrientation(trapSide === "BLACK" ? "black" : "white");
  };

  const handleMove = (input: MoveInput): boolean => {
    if (!waitingForUser || !currentFrame) return false;
    if (!moveInputsEqual(input, currentFrame.input)) {
      const attempted = describeAttemptSan(currentFen, input);
      setWrongCount((count) => count + 1);
      setFeedback({
        kind: "error",
        text: `“${attempted}” is not the punishing continuation. Try again${hintVisible ? "" : " or use a hint"}.`,
      });
      return false;
    }
    let nextIndex = localPly + 1;
    while (nextIndex < frames.length && frames[nextIndex].side !== trapSide) {
      nextIndex += 1;
    }
    setLocalPly(nextIndex);
    setHintVisible(false);
    if (nextIndex >= frames.length) {
      setStatus("complete");
      setFeedback({
        kind: "success",
        text:
          wrongCount === 0
            ? "Trap completed! You found the punishment."
            : "Trap completed. Review the line and try again for a clean solve.",
      });
      void recordOutcome(true);
    } else {
      setFeedback({ kind: "info", text: "Correct punishment — keep going." });
    }
    return true;
  };

  const handleShowSolution = () => {
    if (status !== "waiting") return;
    const remaining = frames.slice(localPly).map((frame) => frame.san);
    setLocalPly(frames.length);
    setStatus("failed");
    setHintVisible(false);
    setFeedback({
      kind: "info",
      text: `Solution: ${remaining.join(" ")}. ${trap.punishment}`,
    });
    void recordOutcome(false);
  };

  const historyEntries = useMemo<MoveHistoryEntry[]>(
    () =>
      frames.slice(0, localPly).map((frame) => ({
        ply: frame.ply,
        moveNumber: frame.moveNumber,
        color: frame.color,
        san: frame.san,
        title: frame.isCriticalMistake
          ? `Critical mistake: ${frame.explanation}`
          : frame.explanation,
      })),
    [frames, localPly],
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 space-y-4">
        <div className="mx-auto w-full max-w-[40rem]">
          <ChessBoardView
            fen={currentFen}
            orientation={orientation}
            onMove={handleMove}
            interactive={waitingForUser}
            lastMove={
              lastFrame
                ? { from: lastFrame.input.from, to: lastFrame.input.to }
                : null
            }
            arrows={
              hintVisible && currentFrame
                ? [
                    {
                      startSquare: currentFrame.input.from,
                      endSquare: currentFrame.input.to,
                      color: "#1f7a4d",
                    },
                  ]
                : undefined
            }
            boardTheme="forest"
            showAnimations
          />
        </div>
        <div className="mx-auto flex w-full max-w-[40rem] items-center gap-2">
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) => (value === "white" ? "black" : "white"))
            }
            onReset={resetPractice}
            className="flex-1"
          />
        </div>
        <div className="mx-auto w-full max-w-[40rem] rounded-xl border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Moves played
          </p>
          <MoveHistory
            entries={historyEntries}
            currentPly={localPly}
            emptyMessage="The trap position will appear here after the opening moves."
            scrollClassName="max-h-44"
          />
        </div>
      </div>

      <aside className="min-w-0 space-y-4">
        <Card size="sm" className="shadow-none">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm">Practice the trap</CardTitle>
            <CardDescription className="text-xs">
              Play the winning side and find the punishment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">You play {SIDE_LABELS[trapSide]}</Badge>
              <Badge variant="outline">{Math.max(0, frames.length - trap.criticalMistakePly)} plies to solve</Badge>
              {progress.practiceCompleted ? (
                <Badge variant="secondary">
                  <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
                  Practice completed
                </Badge>
              ) : null}
            </div>
            {status === "waiting" ? (
              <>
                <p className="font-medium">
                  {waitingForUser && currentFrame
                    ? `Move ${currentFrame.moveNumber}: find the punishment for ${SIDE_LABELS[trapSide]}.`
                    : "Position ready."}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  The critical mistake has been played. Punish it with the
                  correct continuation; the opponent&apos;s replies are played
                  automatically.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!waitingForUser}
                    onClick={() => {
                      if (!currentFrame) return;
                      setHintVisible(true);
                      setFeedback({
                        kind: "info",
                        text: `Hint: play ${currentFrame.san} (${currentFrame.input.from} → ${currentFrame.input.to}).`,
                      });
                    }}
                  >
                    <Lightbulb className="size-3.5" aria-hidden="true" />
                    Hint
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleShowSolution}
                  >
                    Show solution
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={resetPractice}
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Restart
                  </Button>
                </div>
              </>
            ) : status === "complete" ? (
              <div className="space-y-2">
                <p className="flex items-center gap-2 font-medium">
                  <Trophy className="size-4 text-primary" aria-hidden="true" />
                  Trap solved
                </p>
                <p className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-xs leading-relaxed">
                  {trap.punishment}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {trap.explanation}
                </p>
                <Button type="button" size="sm" onClick={resetPractice}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Practice again
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="font-medium">Solution revealed</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {trap.punishment}
                </p>
                <Button type="button" size="sm" onClick={resetPractice}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Try again
                </Button>
              </div>
            )}
            {feedback ? (
              <p
                role={feedback.kind === "error" ? "alert" : "status"}
                className={
                  feedback.kind === "error"
                    ? "rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-xs text-destructive"
                    : feedback.kind === "success"
                      ? "rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-2 text-xs text-primary"
                      : "rounded-lg border border-border bg-muted/40 px-2.5 py-2 text-xs text-muted-foreground"
                }
              >
                {feedback.text}
              </p>
            ) : null}
            {wrongCount > 0 ? (
              <p className="text-[0.68rem] text-muted-foreground">
                Incorrect attempts this round: {wrongCount}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </aside>
    </div>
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

function DefenseMode({
  trap,
  frames,
  defensePlan,
  progress,
  onResult,
}: {
  trap: TrapDetailView;
  frames: TrapFrame[];
  defensePlan: ReturnType<typeof buildTrapDefensePlan>;
  progress: TrapProgressState;
  onResult: (mode: "defense", success: boolean) => Promise<boolean>;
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
  const [orientation, setOrientation] = useState<"white" | "black">(
    victimSide === "BLACK" ? "black" : "white",
  );
  const [status, setStatus] = useState<"waiting" | "escaped" | "trapped">("waiting");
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
      : frames[localPly - 1]?.fenAfter ?? trap.startingFen;
  const expectedTrapFrame = localPly < frames.length ? frames[localPly] ?? null : null;
  const waitingForUser =
    status === "waiting" &&
    Boolean(expectedTrapFrame) &&
    expectedTrapFrame?.side === victimSide;
  const lastFrame = localPly > 0 ? frames[localPly - 1] ?? null : null;
  const atCriticalMoment =
    expectedTrapFrame?.ply === trap.criticalMistakePly;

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
    setOrientation(victimSide === "BLACK" ? "black" : "white");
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

  const historyEntries = useMemo<MoveHistoryEntry[]>(() => {
    const entries: MoveHistoryEntry[] = frames
      .slice(0, localPly)
      .map((frame) => ({
        ply: frame.ply,
        moveNumber: frame.moveNumber,
        color: frame.color,
        san: frame.san,
        title: frame.isCriticalMistake
          ? `Trap move: ${frame.explanation}`
          : frame.explanation,
      }));
    if (escapedFrame) {
      entries.push({
        ply: escapedFrame.ply,
        moveNumber: escapedFrame.moveNumber,
        color: escapedFrame.color,
        san: escapedFrame.san,
        title: "Safe deviation",
      });
    }
    return entries;
  }, [escapedFrame, frames, localPly]);

  const hintArrow =
    hintVisible && expectedTrapFrame && atCriticalMoment
      ? [
          {
            startSquare: defensePlan.safeDefenseInput.from,
            endSquare: defensePlan.safeDefenseInput.to,
            color: "#1f7a4d",
          },
        ]
      : undefined;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 space-y-4">
        <div className="mx-auto w-full max-w-[40rem]">
          <ChessBoardView
            fen={currentFen}
            orientation={orientation}
            onMove={handleMove}
            interactive={waitingForUser}
            lastMove={
              escapedFrame
                ? { from: escapedFrame.input.from, to: escapedFrame.input.to }
                : lastFrame
                  ? { from: lastFrame.input.from, to: lastFrame.input.to }
                  : null
            }
            arrows={hintArrow}
            boardTheme="forest"
            showAnimations
          />
        </div>
        <div className="mx-auto flex w-full max-w-[40rem] items-center gap-2">
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) => (value === "white" ? "black" : "white"))
            }
            onReset={resetDefense}
            className="flex-1"
          />
        </div>
        <div className="mx-auto w-full max-w-[40rem] rounded-xl border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Moves played
          </p>
          <MoveHistory
            entries={historyEntries}
            currentPly={historyEntries.length}
            emptyMessage="Play as the defending side to see the moves."
            scrollClassName="max-h-44"
          />
        </div>
      </div>

      <aside className="min-w-0 space-y-4">
        <Card size="sm" className="shadow-none">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm">Defend against the trap</CardTitle>
            <CardDescription className="text-xs">
              Play the defending side and avoid the trap.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">You defend as {SIDE_LABELS[victimSide]}</Badge>
              {progress.defenseCompleted ? (
                <Badge variant="secondary">
                  <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
                  Defense completed
                </Badge>
              ) : null}
            </div>
            {status === "waiting" ? (
              <>
                <p className="font-medium">
                  {atCriticalMoment
                    ? "Critical moment! Find a move that avoids the trap."
                    : `Move ${expectedTrapFrame?.moveNumber ?? "—"}: play on as ${SIDE_LABELS[victimSide]}.`}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Your opponent follows {trap.title} automatically. Play a
                  different legal move from the trap line to step off it, or
                  find the documented safe defence at the critical moment. If
                  you follow the trap line all the way, the trap springs.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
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
                          text: `Hint: the critical mistake happens on ply ${trap.criticalMistakePly}. You can step off the trap line with a different legal move at any point.`,
                        });
                      }
                    }}
                  >
                    <Lightbulb className="size-3.5" aria-hidden="true" />
                    Hint
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={resetDefense}
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Restart
                  </Button>
                </div>
              </>
            ) : status === "escaped" ? (
              <div className="space-y-2">
                <p className="flex items-center gap-2 font-medium text-primary">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  Trap avoided!
                </p>
                <p className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-xs leading-relaxed">
                  {trap.defensiveContinuation}
                </p>
                <p className="text-xs text-muted-foreground">
                  Documented safe move at the critical moment:{" "}
                  <span className="font-mono text-foreground">
                    {defensePlan.safeDefenseSan}
                  </span>
                </p>
                <Button type="button" size="sm" onClick={resetDefense}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Try again
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="flex items-center gap-2 font-medium text-destructive">
                  <ShieldAlert className="size-4" aria-hidden="true" />
                  You fell for the trap
                </p>
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs leading-relaxed text-destructive">
                  {trap.punishment}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {trap.defensiveContinuation}
                </p>
                <Button type="button" size="sm" onClick={resetDefense}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Try again
                </Button>
              </div>
            )}
            {feedback ? (
              <p
                role={feedback.kind === "error" ? "alert" : "status"}
                className={
                  feedback.kind === "error"
                    ? "rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-xs text-destructive"
                    : feedback.kind === "success"
                      ? "rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-2 text-xs text-primary"
                      : "rounded-lg border border-border bg-muted/40 px-2.5 py-2 text-xs text-muted-foreground"
                }
              >
                {feedback.text}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

export function TrapDetail({ trap }: { trap: TrapDetailView }) {
  const trapSide = (trap.side ?? "WHITE") as TrapSide;
  const [mode, setMode] = useState<"learn" | "practice" | "defense">("learn");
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
    [trap.criticalMistakePly, trap.defenseMoves, trap.moves, trap.moveExplanations, trap.slug, trapSide],
  );
  const frames = useMemo(
    () => buildTrapFramesForContent(contentForPlans, trap.startingFen),
    [contentForPlans, trap.startingFen],
  );
  const defensePlan = useMemo(
    () => buildTrapDefensePlan(contentForPlans),
    [contentForPlans],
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

  const learnComplete = useCallback(
    () => recordResult("learn", true),
    [recordResult],
  );
  const practiceResult = useCallback(
    (modeArg: "practice", success: boolean) => recordResult(modeArg, success),
    [recordResult],
  );
  const defenseResult = useCallback(
    (modeArg: "defense", success: boolean) => recordResult(modeArg, success),
    [recordResult],
  );

  const criticalFrame = frames[trap.criticalMistakePly - 1];

  return (
    <div className="space-y-6">
      <Link
        href="/learn/traps"
        className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to trap library
      </Link>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {trap.ecoCode ? (
              <Badge variant="secondary" className="font-mono">
                {trap.ecoCode}
              </Badge>
            ) : null}
            <Badge variant="outline">{SIDE_LABELS[trapSide]} sets the trap</Badge>
            <Badge variant="outline">{DIFFICULTY_LABELS[trap.difficulty]}</Badge>
            {trap.isVerified ? (
              <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">
                <ShieldCheck className="size-3" aria-hidden="true" />
                Verified line
              </Badge>
            ) : null}
            {progress.learnCompleted ? (
              <Badge variant="secondary">
                <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
                Learn completed
              </Badge>
            ) : null}
            {progress.practiceCompleted ? (
              <Badge variant="secondary">
                <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
                Practice completed
              </Badge>
            ) : null}
            {progress.defenseCompleted ? (
              <Badge variant="secondary">
                <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
                Defense completed
              </Badge>
            ) : null}
          </div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            {trap.title}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground text-pretty">
            {trap.description}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
            {trap.openingLabel ? (
              trap.openingSlug ? (
                <Link
                  href={`/learn/openings/${trap.openingSlug}`}
                  className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                >
                  <BookOpen className="size-3.5" aria-hidden="true" />
                  {trap.openingLabel}
                </Link>
              ) : (
                <span className="text-muted-foreground">{trap.openingLabel}</span>
              )
            ) : null}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { key: "learn", label: "Learn mode", done: progress.learnCompleted },
            { key: "practice", label: "Practice mode", done: progress.practiceCompleted },
            { key: "defense", label: "Defense mode", done: progress.defenseCompleted },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.key}
            type="button"
            size="sm"
            variant={mode === tab.key ? "default" : "outline"}
            onClick={() => setMode(tab.key)}
            aria-pressed={mode === tab.key}
          >
            {tab.done ? (
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
            ) : (
              <Target className="size-3.5" aria-hidden="true" />
            )}
            {tab.label}
          </Button>
        ))}
      </div>

      <Card className="shadow-none">
        <CardContent className="pt-5">
          {mode === "learn" ? (
            <LearnMode
              trap={trap}
              frames={frames}
              progress={progress}
              onComplete={learnComplete}
            />
          ) : mode === "practice" ? (
            <PracticeMode
              trap={trap}
              frames={frames}
              trapSide={trapSide}
              progress={progress}
              onResult={practiceResult}
            />
          ) : (
            <DefenseMode
              trap={trap}
              frames={frames}
              defensePlan={defensePlan}
              progress={progress}
              onResult={defenseResult}
            />
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base">Critical mistake</CardTitle>
            <CardDescription>
              {criticalFrame
                ? `Move ${Math.ceil(criticalFrame.ply / 2)}${criticalFrame.ply % 2 === 0 ? "..." : "."} ${criticalFrame.san}`
                : `Ply ${trap.criticalMistakePly}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed">
            <p>{trap.criticalMistake}</p>
            <div className="border-t border-border pt-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Tactical punishment
              </p>
              <p>{trap.punishment}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base">Explanation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>{trap.explanation}</p>
            <div className="border-t border-border pt-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Defensive continuation
              </p>
              <p>{trap.defensiveContinuation}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base">Trap line</CardTitle>
            <CardDescription>
              {splitSanLine(trap.moves).length} plies starting from the standard
              initial position.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <TrapMoveText moves={splitSanLine(trap.moves)} />
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              <CopyButton text={trap.pgn} label="PGN" />
              <CopyButton text={trap.moves} label="SAN moves" />
            </div>
            <div className="border-t border-border pt-3">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Defensive line
              </p>
              <TrapMoveText moves={splitSanLine(trap.defenseMoves)} />
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base">Exact PGN</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <pre className="scrollbar-thin max-h-72 overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs leading-relaxed">
              {trap.pgn}
            </pre>
            <div className="space-y-1.5 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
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
                with chess.js, with Stockfish 19 Lite checking the tactical
                outcome where possible.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
