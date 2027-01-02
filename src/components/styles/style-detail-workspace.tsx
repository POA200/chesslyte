"use client";

import { useAiContextPublisher } from "@/modules/ai-assistant/ui-context";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Chess } from "chess.js";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  Info,
  Layers,
  Lightbulb,
  ListChecks,
  RotateCcw,
  Shield,
  Sparkles,
  Target,
  ThumbsUp,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MasteryDots } from "@/components/academy/mastery-dots";
import {
  BOARD_THEMES,
  boardThemeNameFromSetting,
} from "@/components/chess/board-theme";
import { useUserPreferences } from "@/components/providers/user-preferences-provider";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceNarration } from "@/components/voice/use-voice-narration";
import type { ChessWorkspacePanel } from "@/components/chess/chess-context-menu";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { useMovePlayback } from "@/hooks/use-move-playback";
import { usePositionAnalysis } from "@/hooks/use-position-analysis";
import { useStockfish } from "@/hooks/use-stockfish";
import { replayAcademyMoves } from "@/modules/academy/chess";
import { academyAccuracy, masteryLabel } from "@/modules/academy/progress";
import {
  STARTING_FEN,
  getStatusForFen,
  pvToSan,
  promotionToSymbol,
  sideToMoveFromFen,
  type MoveInput,
} from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import {
  formatWhiteScore,
  toWhitePerspective,
} from "@/modules/engine/evaluation";
import type { EngineScore } from "@/modules/engine/types";
import type {
  ChessStyleDetailView,
  StyleExerciseFeedback,
  StyleExerciseClient,
  StyleVerdict,
} from "@/modules/chess-styles/types";
import { cn } from "@/lib/utils";
import { submitStyleExerciseAction } from "@/server/actions/styles";
import {
  buildStyleFeedbackNarration,
  buildStyleLearnNarration,
  buildStylePracticeIntroNarration,
} from "@/modules/voice-coach/narration";

const VERDICT_STYLES: Record<StyleVerdict, string> = {
  best: "border-success/30 bg-success-soft text-success",
  playable:
    "border-highlight/35 bg-highlight-soft text-highlight-foreground dark:text-highlight",
  inferior: "border-destructive/30 bg-destructive/10 text-destructive",
};

const VERDICT_LABELS: Record<StyleVerdict, string> = {
  best: "Best",
  playable: "Playable",
  inferior: "Inferior",
};

const VERDICT_ICONS: Record<StyleVerdict, typeof CheckCircle2> = {
  best: CheckCircle2,
  playable: Info,
  inferior: AlertTriangle,
};

type StyleWorkspaceMode = "learn" | "practice";

export function StyleDetailWorkspace({
  style,
  initialMode = "learn",
}: {
  style: ChessStyleDetailView;
  initialMode?: StyleWorkspaceMode;
}) {
  const [mode, setMode] = useState<StyleWorkspaceMode>(initialMode);
  useAiContextPublisher(`chess-style:${style.id}`, {
    lesson: {
      title: style.name,
      summary: `${style.tagline} ${style.philosophy}`.slice(0, 600),
      category: "Chess styles",
      keyPoints: style.typicalPlans.slice(0, 4).map((plan) => plan.slice(0, 220)),
    },
  });
  if (style.examples.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <div className="rounded-xl border border-border bg-card p-6 text-center">
          <p className="font-medium">This style has no examples yet.</p>
          <Button asChild size="sm" variant="outline" className="mt-3">
            <Link href="/learn/chess-styles">Back to Chess Styles</Link>
          </Button>
        </div>
      </div>
    );
  }
  if (mode === "practice") {
    return (
      <StylePracticeView
        key="practice"
        style={style}
        onModeChange={setMode}
      />
    );
  }
  return (
    <StyleLearnView key="learn" style={style} onModeChange={setMode} />
  );
}

function ModeSwitch({
  mode,
  onModeChange,
}: {
  mode: StyleWorkspaceMode;
  onModeChange: (mode: StyleWorkspaceMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Style lesson mode"
      className="flex items-center gap-0.5 rounded-lg border border-border bg-muted/30 p-0.5"
    >
      <Button
        type="button"
        size="sm"
        variant={mode === "learn" ? "secondary" : "ghost"}
        className="h-7 rounded-md px-2 text-[0.7rem]"
        onClick={() => onModeChange("learn")}
        aria-pressed={mode === "learn"}
      >
        <BookOpen className="size-3" aria-hidden="true" />
        Examples
      </Button>
      <Button
        type="button"
        size="sm"
        variant={mode === "practice" ? "secondary" : "ghost"}
        className="h-7 rounded-md px-2 text-[0.7rem]"
        onClick={() => onModeChange("practice")}
        aria-pressed={mode === "practice"}
      >
        <Target className="size-3" aria-hidden="true" />
        Practice
      </Button>
    </div>
  );
}

function StyleTopBar({
  style,
  mode,
  onModeChange,
}: {
  style: ChessStyleDetailView;
  mode: StyleWorkspaceMode;
  onModeChange: (mode: StyleWorkspaceMode) => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Button
        asChild
        variant="ghost"
        size="icon-sm"
        className="shrink-0 rounded-xl"
        title="Back to Chess Styles"
      >
        <Link href="/learn/chess-styles" aria-label="Back to Chess Styles">
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Link>
      </Button>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{style.name}</p>
        <p className="hidden truncate text-[0.68rem] text-muted-foreground sm:block">
          Chess Styles · {mode === "learn" ? "Annotated examples" : "Practice exercises"}
        </p>
      </div>
      <div className="ml-auto">
        <ModeSwitch mode={mode} onModeChange={onModeChange} />
      </div>
    </div>
  );
}

function styleGuidePanels(style: ChessStyleDetailView): ChessWorkspacePanel[] {
  const exampleSources = style.examples.map((example) => ({
    title: example.title,
    sourceName: example.sourceName,
    sourceUrl: example.sourceUrl,
    sourceLicense: example.sourceLicense,
    sourceNotes: example.sourceNotes,
  }));
  return [
    {
      id: "overview",
      label: "Philosophy & plans",
      description: style.tagline,
      icon: <BookOpen className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-4 text-sm">
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Philosophy
            </h3>
            <p className="leading-relaxed">{style.philosophy}</p>
          </section>
          <section className="space-y-2 border-t border-border pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Typical plans
            </h3>
            <ul className="space-y-1.5">
              {style.typicalPlans.map((plan, index) => (
                <li key={index} className="flex items-start gap-2 text-xs leading-relaxed">
                  <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
                  <span>{plan}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="space-y-2 border-t border-border pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Training advice
            </h3>
            <ul className="space-y-1.5">
              {style.trainingAdvice.map((advice, index) => (
                <li key={index} className="flex items-start gap-2 text-xs leading-relaxed">
                  <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
                  <span>{advice}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ),
    },
    {
      id: "topics",
      label: "Topics",
      description: `${style.topics.length} core concepts`,
      icon: <Layers className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-3 text-sm">
          {style.topics.map((topic) => (
            <section
              key={topic.name}
              className="rounded-lg border border-border/70 bg-muted/20 p-2.5"
            >
              <h3 className="text-sm font-semibold">{topic.name}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {topic.summary}
              </p>
              <ul className="mt-2 space-y-1">
                {topic.keyIdeas.map((idea, index) => (
                  <li key={index} className="flex items-start gap-2 text-xs leading-relaxed">
                    <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
                    <span>{idea}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ),
    },
    {
      id: "strengths",
      label: "Strengths & weaknesses",
      description: "What the style does well and where it can struggle",
      icon: <Shield className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-4 text-sm">
          <section className="space-y-2">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <ThumbsUp className="size-3.5 text-success" aria-hidden="true" />
              Strengths
            </h3>
            <ul className="space-y-1.5">
              {style.strengths.map((item, index) => (
                <li key={index} className="flex items-start gap-2 text-xs leading-relaxed">
                  <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-success/70" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="space-y-2 border-t border-border pt-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <AlertTriangle className="size-3.5 text-highlight" aria-hidden="true" />
              Weaknesses
            </h3>
            <ul className="space-y-1.5">
              {style.weaknesses.map((item, index) => (
                <li key={index} className="flex items-start gap-2 text-xs leading-relaxed">
                  <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-highlight/80" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ),
    },
    {
      id: "source",
      label: "Source & attribution",
      description: "Sources and licenses for this style lesson",
      icon: <BookOpen className="size-4" aria-hidden="true" />,
      content: (
        <div className="space-y-3 text-xs leading-relaxed text-muted-foreground">
          <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/20 p-2.5">
            <p className="font-medium text-foreground">{style.name} lesson</p>
            <p>
              <span className="font-medium text-foreground">Source:</span>{" "}
              {style.sourceName}
            </p>
            {style.sourceUrl ? (
              <p>
                <span className="font-medium text-foreground">Reference:</span>{" "}
                <a
                  href={style.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-primary underline-offset-4 hover:underline"
                >
                  {style.sourceUrl}
                </a>
              </p>
            ) : null}
            <p>
              <span className="font-medium text-foreground">License:</span>{" "}
              {style.sourceLicense}
            </p>
            <p>
              <span className="font-medium text-foreground">Notes:</span>{" "}
              {style.sourceNotes}
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-medium text-foreground">Examples & games</p>
            {exampleSources.map((source) => (
              <div
                key={source.title}
                className="space-y-1 rounded-lg border border-border/70 p-2.5"
              >
                <p className="font-medium text-foreground">{source.title}</p>
                <p>{source.sourceName}</p>
                {source.sourceUrl ? (
                  <p>
                    <a
                      href={source.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-primary underline-offset-4 hover:underline"
                    >
                      {source.sourceUrl}
                    </a>
                  </p>
                ) : null}
                <p>{source.sourceLicense}</p>
                <p>{source.sourceNotes}</p>
              </div>
            ))}
          </div>
        </div>
      ),
    },
  ];
}

function formatScore(
  score: EngineScore,
  sideToMove: "white" | "black",
): string {
  return formatWhiteScore(toWhitePerspective(score, sideToMove));
}

function StyleLearnView({
  style,
  onModeChange,
}: {
  style: ChessStyleDetailView;
  onModeChange: (mode: StyleWorkspaceMode) => void;
}) {
  const preferences = useUserPreferences();
  const arrowColor =
    BOARD_THEMES[boardThemeNameFromSetting(preferences.boardTheme)]?.arrow ??
    BOARD_THEMES.forest.arrow;
  const [exampleIndex, setExampleIndex] = useState(0);
  const example = style.examples[exampleIndex] ?? style.examples[0];
  const replay = useMemo(
    () => replayAcademyMoves(example.startFen, example.moves),
    [example],
  );
  const [ply, setPly] = useState(0);
  const safePly = Math.max(0, Math.min(replay.moves.length, ply));
  const currentFen = replay.fens[safePly] ?? example.startFen ?? "";
  const currentMove = safePly > 0 ? replay.moves[safePly - 1] : null;
  const currentAnnotation =
    safePly > 0
      ? example.annotations.find((annotation) => annotation.ply === safePly)
      : null;
  const learnNarration = useMemo(
    () =>
      buildStyleLearnNarration({
        styleName: style.name,
        exampleTitle: example.title,
        exampleDescription: example.description,
        ply: safePly,
        move: currentMove,
        annotationText: currentAnnotation?.text ?? null,
      }),
    [
      currentAnnotation?.text,
      currentMove,
      example.description,
      example.title,
      safePly,
      style.name,
    ],
  );
  const voice = useVoiceNarration(learnNarration.text, {
    key: `style-learn:${style.id}:${example.id}:${safePly}:${currentMove?.san ?? "intro"}`,
    context: learnNarration.context,
  });
  const stopVoice = voice.stop;
  const playback = useMovePlayback({
    currentPly: ply,
    totalPlies: replay.moves.length,
    onGoToPly: setPly,
    hold: voice.isSpeaking,
    resetKey: `${style.id}:${exampleIndex}`,
  });
  const orientationState = useBoardOrientation(
    sideToMoveFromFen(example.startFen ?? STARTING_FEN),
  );
  const gameStatus = useMemo(() => getStatusForFen(currentFen), [currentFen]);
  const terminalOutcome: "white" | "black" | "draw" | null = gameStatus.isGameOver
    ? gameStatus.isCheckmate
      ? gameStatus.winner
      : "draw"
    : null;
  const terminalLabel =
    terminalOutcome === "white"
      ? "1-0"
      : terminalOutcome === "black"
        ? "0-1"
        : terminalOutcome === "draw"
          ? "½-½"
          : null;

  const [compact] = useState(() => {
    if (typeof window === "undefined") return false;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const narrow = window.innerWidth < 768;
    const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
    return coarse || narrow || lowCores;
  });
  const stockfish = useStockfish({ autoInit: true });
  const analysisSettings = useMemo(
    () =>
      compact
        ? { depth: 8, movetimeMs: 500, multiPV: 3, skillLevel: 20 }
        : { depth: 12, movetimeMs: 750, multiPV: 3, skillLevel: 20 },
    [compact],
  );
  const analysis = usePositionAnalysis({
    fen: currentFen,
    autoAnalyze: stockfish.status === "ready" && !playback.playing,
    engineStatus: stockfish.status,
    analyze: stockfish.analyze,
    settings: analysisSettings,
  });
  const activeSnapshot =
    analysis.snapshot?.fen === currentFen ? analysis.snapshot : null;
  const evaluationScore = useMemo<EngineScore | null>(() => {
    if (!activeSnapshot) return null;
    const line =
      activeSnapshot.lines.find((item) => item.multipv === 1) ??
      activeSnapshot.lines[0];
    if (!line) return null;
    return toWhitePerspective(line.score, activeSnapshot.sideToMove);
  }, [activeSnapshot]);
  const topLines = useMemo(() => {
    if (!activeSnapshot) return [];
    return activeSnapshot.lines.slice(0, 3).map((line) => ({
      multipv: line.multipv,
      score: formatScore(line.score, activeSnapshot.sideToMove),
      moves: pvToSan(currentFen, line.pv).slice(0, 10),
    }));
  }, [activeSnapshot, currentFen]);

  const annotations = useMemo(() => {
    if (!currentMove) return undefined;
    return {
      arrows: [
        {
          from: currentMove.from as Square,
          to: currentMove.to as Square,
          color: arrowColor,
        },
      ],
    };
  }, [arrowColor, currentMove]);

  useAiContextPublisher(`style-example:${style.id}:${example.id}`, {
    lesson: {
      title: `${style.name}: ${example.title}`,
      summary: example.description.slice(0, 600),
      category: "Chess styles",
      keyPoints: style.typicalPlans.slice(0, 4).map((plan) => plan.slice(0, 220)),
    },
    fen: currentFen,
    moves: replay.moves.slice(0, safePly).map((move) => move.san),
    ...(currentMove?.san ? { selectedMove: currentMove.san } : {}),
    ...(activeSnapshot && activeSnapshot.lines[0]
      ? {
          engine: {
            source: "stockfish" as const,
            fen: currentFen,
            depth: activeSnapshot.depth,
            score: activeSnapshot.lines[0].score,
            bestMove: activeSnapshot.lines[0].pv[0] ?? null,
            pv: activeSnapshot.lines[0].pv.slice(0, 12),
            pvSan: pvToSan(currentFen, activeSnapshot.lines[0].pv).slice(0, 12),
            lines: activeSnapshot.lines.slice(0, 3).map((line) => ({
              multipv: line.multipv,
              depth: line.depth,
              score: line.score,
              pv: line.pv.slice(0, 12),
              pvSan: pvToSan(currentFen, line.pv).slice(0, 12),
            })),
          },
        }
      : {}),
  });

  const entries = useMemo<MoveHistoryEntry[]>(
    () =>
      replay.moves.map((move) => ({
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
        title: example.annotations.find((item) => item.ply === move.ply)?.text,
      })),
    [example.annotations, replay.moves],
  );

  const selectExample = (index: number) => {
    playback.pause();
    stopVoice();
    setExampleIndex(index);
    setPly(0);
  };

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="secondary" className="shrink-0 text-[0.65rem]">
            {example.kind === "game" ? "Historical game" : "Annotated position"}
          </Badge>
          <p className="truncate text-sm font-semibold">{example.title}</p>
        </div>
        <Badge variant="outline" className="shrink-0 text-[0.65rem]">
          Move {safePly} / {replay.moves.length}
        </Badge>
      </div>
      <p className="line-clamp-1 text-xs text-muted-foreground">
        {example.description}
      </p>
      <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90" aria-live="polite">
        {currentMove
          ? `${currentMove.moveNumber}${
              currentMove.color === "white" ? "." : "..."
            } ${currentMove.san} — ${
              currentAnnotation?.text ?? "Follow the annotated continuation."
            }`
          : "Use the controls to step through the example, or press play to watch the line."}
      </p>
    </div>
  );

  const enginePanel = (
    <div className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Cpu className="size-3.5 text-primary" aria-hidden="true" />
          Stockfish evaluation
        </p>
        {evaluationScore ? (
          <Badge variant="outline" className="font-mono text-[0.68rem]">
            {formatWhiteScore(evaluationScore)}
          </Badge>
        ) : null}
      </div>
      {stockfish.status === "error" ? (
        <p className="text-[0.68rem] leading-relaxed text-destructive">
          {stockfish.error ?? "Stockfish is unavailable in this browser."}
        </p>
      ) : stockfish.status === "idle" || stockfish.status === "loading" ? (
        <p className="text-[0.68rem] text-muted-foreground">Loading Stockfish…</p>
      ) : analysis.isAnalyzing && topLines.length === 0 ? (
        <p className="text-[0.68rem] text-muted-foreground">Analyzing position…</p>
      ) : topLines.length > 0 ? (
        <div className="space-y-1.5">
          {analysis.isAnalyzing ? (
            <p className="text-[0.62rem] text-muted-foreground">
              Updating… depth {activeSnapshot?.depth ?? "—"}
            </p>
          ) : null}
          {topLines.map((line) => (
            <div key={line.multipv} className="text-[0.68rem] leading-relaxed">
              <span className="font-mono font-semibold">{line.score}</span>{" "}
              <span className="font-mono text-muted-foreground">
                {line.moves.join(" ")}
              </span>
            </div>
          ))}
          <p className="text-[0.62rem] text-muted-foreground">
            Genuine Stockfish analysis · depth {activeSnapshot?.depth ?? "—"}
          </p>
        </div>
      ) : (
        <p className="text-[0.68rem] text-muted-foreground">
          No evaluation available for this position.
        </p>
      )}
    </div>
  );

  const sidePanel = (
    <div className="space-y-3 text-sm">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Examples
          </p>
          <Badge variant="outline" className="text-[0.62rem]">
            {exampleIndex + 1} / {style.examples.length}
          </Badge>
        </div>
        <div className="space-y-1">
          {style.examples.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectExample(index)}
              className={cn(
                "w-full rounded-lg border px-2 py-1.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                index === exampleIndex
                  ? "border-primary/50 bg-primary/10"
                  : "border-border/70 hover:bg-muted/40",
              )}
            >
              <span className="flex items-center gap-1.5">
                <span className="truncate font-medium">{item.title}</span>
              </span>
              <span className="mt-0.5 block text-[0.62rem] text-muted-foreground">
                {item.kind === "game" ? "Historical game" : "Annotated position"} ·{" "}
                {item.moves.length} plies
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1 rounded-lg border border-border/70 p-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Move history
        </p>
        <MoveHistory
          entries={entries}
          currentPly={safePly > 0 ? safePly : null}
          onSelectPly={(target) => playback.goToPly(target)}
          emptyMessage="No moves in this example."
          scrollClassName="max-h-40"
        />
      </div>

      {enginePanel}

      <div className="space-y-2 rounded-lg border border-border/70 p-2.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
          Alternative move comparison
        </p>
        {example.alternatives.map((alternative, index) => {
          const VerdictIcon = VERDICT_ICONS[alternative.verdict];
          return (
            <div
              key={`${alternative.san}-${index}`}
              className="space-y-1 rounded-md border border-border/60 p-2"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-xs font-semibold">
                  {alternative.san}
                </span>
                <Badge
                  variant="outline"
                  className={cn(
                    "gap-1 rounded-full px-1.5 py-0 text-[0.6rem]",
                    VERDICT_STYLES[alternative.verdict],
                  )}
                >
                  <VerdictIcon className="size-2.5" aria-hidden="true" />
                  {VERDICT_LABELS[alternative.verdict]}
                </Badge>
              </div>
              <p className="text-[0.68rem] leading-relaxed">{alternative.explanation}</p>
              <p className="text-[0.65rem] leading-relaxed text-muted-foreground">
                Consequence: {alternative.strategicConsequence}
              </p>
            </div>
          );
        })}
        {example.alternatives.some((item) => item.fen) ? (
          <p className="text-[0.62rem] text-muted-foreground">
            Alternatives marked with a position are evaluated from that position.
          </p>
        ) : null}
      </div>

      {example.historical ? (
        <div className="space-y-1 rounded-lg border border-border/70 bg-muted/20 p-2.5 text-[0.68rem] leading-relaxed">
          <p className="font-medium text-foreground">{example.historical.white}</p>
          <p className="text-muted-foreground">vs</p>
          <p className="font-medium text-foreground">{example.historical.black}</p>
          <p className="text-muted-foreground">
            {example.historical.event}, {example.historical.year} ·{" "}
            {example.historical.result}
          </p>
        </div>
      ) : null}

      <div className="space-y-1 rounded-lg border border-border/70 p-2.5 text-[0.62rem] leading-relaxed text-muted-foreground">
        <p className="font-semibold uppercase tracking-wide">Example source</p>
        <p>{example.sourceName}</p>
        {example.sourceUrl ? (
          <a
            href={example.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block break-all text-primary underline-offset-4 hover:underline"
          >
            {example.sourceUrl}
          </a>
        ) : null}
        <p>{example.sourceLicense}</p>
        <p>{example.sourceNotes}</p>
      </div>

      <Button
        type="button"
        size="sm"
        className="w-full"
        onClick={() => onModeChange("practice")}
      >
        <Target className="size-3.5" aria-hidden="true" />
        Practise this style
      </Button>
    </div>
  );

  const panels: ChessWorkspacePanel[] = [
    {
      id: "examples-analysis",
      label: "Examples & analysis",
      description:
        "Examples, move history, Stockfish evaluation, alternatives, and source",
      icon: <BookOpen className="size-4" aria-hidden="true" />,
      content: sidePanel,
    },
    ...styleGuidePanels(style),
  ];

  return (
    <UniversalChessWorkspace
      fen={currentFen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      interactive={false}
      lastMove={
        currentMove
          ? {
              from: currentMove.from as Square,
              to: currentMove.to as Square,
            }
          : null
      }
      annotations={annotations}
      evaluation={{
        score: evaluationScore,
        isAnalyzing: analysis.isAnalyzing,
        engineLoading:
          stockfish.status === "idle" || stockfish.status === "loading",
        engineUnavailable: stockfish.status === "error",
        terminalLabel,
        terminalOutcome,
      }}
      instruction={instruction}
      topBar={
        <StyleTopBar style={style} mode="learn" onModeChange={onModeChange} />
      }
      topBarActions={
        <>
          <VoiceCoachControl
            narrationText={learnNarration.text}
            context={learnNarration.context}
          />
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-8 rounded-xl px-2"
            title="Open style assessment"
          >
            <Link href="/learn/chess-styles/assessment">
              <ListChecks className="size-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Assessment</span>
            </Link>
          </Button>
        </>
      }
      controls={{
        currentPly: safePly,
        totalPlies: replay.moves.length,
        onFirst: playback.first,
        onPrevious: playback.previous,
        onNext: playback.next,
        onLast: playback.last,
        canGoPrevious: safePly > 0,
        canGoNext: safePly < replay.moves.length,
        playing: playback.playing,
        onPlayToggle: playback.toggle,
        playbackSpeed: playback.speed,
        onPlaybackSpeedChange: playback.setSpeed,
        onReset: () => playback.goToPly(0),
        resetLabel: "Reset position",
      }}
      sidePanel={sidePanel}
      sidePanelTitle={
        <div className="space-y-0.5">
          <p className="text-sm font-semibold">{style.name} style</p>
          <p className="truncate text-xs text-muted-foreground">{style.tagline}</p>
        </div>
      }
      panels={panels}
      menuTitle="Style guide"
    />
  );
}

function StylePracticeView({
  style,
  onModeChange,
}: {
  style: ChessStyleDetailView;
  onModeChange: (mode: StyleWorkspaceMode) => void;
}) {
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const exercise =
    style.exercises[exerciseIndex] ?? style.exercises[0] ?? null;
  if (!exercise) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <div className="rounded-xl border border-border bg-card p-6 text-center">
          <p className="font-medium">This style has no practice exercises yet.</p>
          <Button asChild size="sm" variant="outline" className="mt-3">
            <Link href="/learn/chess-styles">Back to Chess Styles</Link>
          </Button>
        </div>
      </div>
    );
  }
  return (
    <StylePracticeRunner
      key={exercise.id}
      style={style}
      exercise={exercise}
      exerciseIndex={exerciseIndex}
      exerciseCount={style.exercises.length}
      onSelectExercise={setExerciseIndex}
      onModeChange={onModeChange}
    />
  );
}

function StylePracticeRunner({
  style,
  exercise,
  exerciseIndex,
  exerciseCount,
  onSelectExercise,
  onModeChange,
}: {
  style: ChessStyleDetailView;
  exercise: StyleExerciseClient;
  exerciseIndex: number;
  exerciseCount: number;
  onSelectExercise: (index: number) => void;
  onModeChange: (mode: StyleWorkspaceMode) => void;
}) {
  const router = useRouter();
  const orientationState = useBoardOrientation(
    exercise.userSide === "BLACK" ? "black" : "white",
  );
  const [fen, setFen] = useState(exercise.fen);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(
    null,
  );
  const [feedback, setFeedback] = useState<StyleExerciseFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const lastFeedbackRef = useRef<StyleExerciseFeedback | null>(null);
  const previousHintsRef = useRef(0);

  const practiceIntro = useMemo(
    () =>
      buildStylePracticeIntroNarration({
        styleName: style.name,
        prompt: exercise.prompt,
      }),
    [exercise.prompt, style.name],
  );
  const voice = useVoiceNarration(practiceIntro.text, {
    key: `style-practice:${style.id}:${exercise.id}`,
    context: practiceIntro.context,
  });
  const speak = voice.speak;
  const stopVoice = voice.stop;

  useEffect(() => {
    if (!feedback) {
      lastFeedbackRef.current = null;
      return;
    }
    if (lastFeedbackRef.current === feedback) return;
    lastFeedbackRef.current = feedback;
    const cue = buildStyleFeedbackNarration(feedback);
    speak(cue.text, { context: cue.context });
  }, [feedback, speak]);

  useEffect(() => {
    if (hintsShown > previousHintsRef.current) {
      const hint = exercise.hints[hintsShown - 1];
      if (hint) speak(`Hint: ${hint}`, { context: "solving" });
    }
    previousHintsRef.current = hintsShown;
  }, [exercise.hints, hintsShown, speak]);

  useAiContextPublisher(`style-exercise:${style.id}:${exercise.id}`, {
    lesson: {
      title: `${style.name}: ${exercise.title}`,
      summary: exercise.prompt.slice(0, 600),
      category: "Chess styles",
      keyPoints: style.typicalPlans.slice(0, 4).map((plan) => plan.slice(0, 220)),
    },
    puzzle: {
      objective: exercise.prompt.slice(0, 240),
      theme: style.name.slice(0, 80),
    },
    fen,
  });

  useEffect(() => {
    startedAtRef.current = Date.now();
    const id = setInterval(() => {
      if (startedAtRef.current !== null) {
        setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }
    }, 500);
    return () => clearInterval(id);
  }, []);

  const resetTimer = useCallback(() => {
    startedAtRef.current = Date.now();
    setElapsed(0);
  }, []);

  const handleReset = useCallback(() => {
    if (submitting) return;
    stopVoice();
    setFen(exercise.fen);
    setLastMove(null);
    setFeedback(null);
    setError(null);
    setHintsShown(0);
    resetTimer();
  }, [exercise.fen, resetTimer, stopVoice, submitting]);

  const handleMove = useCallback(
    (input: MoveInput): boolean => {
      if (submitting || feedback) return false;
      const chess = new Chess(fen);
      let move;
      try {
        move = chess.move({
          from: input.from,
          to: input.to,
          promotion: input.promotion
            ? promotionToSymbol(input.promotion)
            : undefined,
        });
      } catch {
        return false;
      }
      if (!move) return false;
      const uci = `${move.from}${move.to}${move.promotion ?? ""}`;
      const fenAfter = chess.fen();
      const playedFrom = move.from as Square;
      const playedTo = move.to as Square;
      const timeSeconds = startedAtRef.current
        ? Math.floor((Date.now() - startedAtRef.current) / 1000)
        : elapsed;
      setSubmitting(true);
      setError(null);
      const attemptToken = crypto.randomUUID();
      void (async () => {
        try {
          const result = await submitStyleExerciseAction({
            styleId: style.id,
            exerciseId: exercise.id,
            attemptToken,
            move: uci,
            timeSeconds,
          });
          if (!result.ok) {
            setError(result.error);
            setSubmitting(false);
            return;
          }
          const data = result.data;
          if (!data) {
            setError("The server did not return feedback for this move.");
            setSubmitting(false);
            return;
          }
          if (startedAtRef.current !== null) {
            setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
            startedAtRef.current = null;
          }
          setFen(fenAfter);
          setLastMove({ from: playedFrom, to: playedTo });
          setFeedback(data);
          setSubmitting(false);
          router.refresh();
        } catch (nextError) {
          setError(
            nextError instanceof Error
              ? nextError.message
              : "Could not submit your move. Please try again.",
          );
          setSubmitting(false);
        }
      })();
      return true;
    },
    [elapsed, exercise.id, feedback, fen, router, style.id, submitting],
  );

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="secondary" className="shrink-0 text-[0.65rem]">
            <Target className="mr-1 size-3" aria-hidden="true" />
            Style practice
          </Badge>
          <p className="truncate text-sm font-semibold">{exercise.title}</p>
        </div>
        <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
          <Clock className="size-3.5" aria-hidden="true" />
          {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
        </span>
      </div>
      <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90">
        {exercise.prompt}
      </p>
      <p
        role={error || feedback?.correct === false ? "alert" : "status"}
        className={cn(
          "line-clamp-1 text-[0.68rem] font-medium",
          error || feedback?.correct === false
            ? "text-destructive"
            : feedback?.correct
              ? "text-success"
              : "text-muted-foreground",
        )}
      >
        {error ??
          (submitting
            ? "Checking your move…"
            : feedback
              ? feedback.message
              : `Play ${exercise.userSide === "WHITE" ? "White" : "Black"} to move.`)}
      </p>
    </div>
  );

  const sidePanel = (
    <div className="space-y-3 text-sm">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">Style mastery</span>
          <MasteryDots mastery={style.progress.mastery} showLabel />
        </div>
        <p className="text-[0.68rem] text-muted-foreground">
          {masteryLabel(style.progress.mastery)} ({style.progress.mastery}/5) ·{" "}
          {style.progress.attempts} attempts ·{" "}
          {style.progress.attempts > 0
            ? `${academyAccuracy(style.progress)}% accuracy`
            : "No attempts yet"}
        </p>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Exercises
        </p>
        <div className="space-y-1">
          {style.exercises.length > 1
            ? style.exercises.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectExercise(index)}
                  className={cn(
                    "w-full rounded-lg border px-2 py-1.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    index === exerciseIndex
                      ? "border-primary/50 bg-primary/10"
                      : "border-border/70 hover:bg-muted/40",
                  )}
                >
                  <span className="block truncate font-medium">
                    {index + 1}. {item.title}
                  </span>
                </button>
              ))
            : null}
        </div>
      </div>

      {!feedback ? (
        <div className="space-y-2 rounded-lg border border-border/70 p-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Candidate moves to consider
          </p>
          <div className="flex flex-wrap gap-1.5">
            {exercise.candidates.map((candidate) => (
              <Badge
                key={candidate.san}
                variant="outline"
                className="font-mono text-xs"
              >
                {candidate.san}
              </Badge>
            ))}
          </div>
          <p className="text-[0.65rem] leading-relaxed text-muted-foreground">
            Move a piece on the board to play your choice. The full comparison
            appears after you submit.
          </p>
        </div>
      ) : null}

      {feedback ? (
        <div className="space-y-3">
          <div
            className={cn(
              "space-y-1 rounded-lg border p-2.5",
              feedback.correct
                ? "border-success/35 bg-success-soft/40"
                : "border-destructive/35 bg-destructive/5",
            )}
          >
            <p className="flex items-center gap-2 text-sm font-medium">
              {feedback.correct ? (
                <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
              ) : (
                <XCircle className="size-4 text-destructive" aria-hidden="true" />
              )}
              {feedback.message}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {feedback.explanation}
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Accepted move{feedback.acceptedMoves && feedback.acceptedMoves.length > 1 ? "s" : ""}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(feedback.acceptedMoves ?? []).map((san) => (
                <Badge key={san} variant="default" className="font-mono">
                  {san}
                </Badge>
              ))}
            </div>
          </div>
          <div className="space-y-2 border-t border-border pt-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Candidate move comparison
            </p>
            {feedback.candidateMoves.map((candidate) => {
              const VerdictIcon = VERDICT_ICONS[candidate.verdict];
              const played =
                feedback.matchedMove === candidate.san.replace(/[!?]+$/g, "");
              return (
                <div
                  key={candidate.san}
                  className={cn(
                    "space-y-1 rounded-lg border p-2.5",
                    played ? "border-primary/50 bg-primary/5" : "border-border/70",
                  )}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold">
                      {candidate.san}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "gap-1 rounded-full px-1.5 py-0 text-[0.6rem]",
                        VERDICT_STYLES[candidate.verdict],
                      )}
                    >
                      <VerdictIcon className="size-2.5" aria-hidden="true" />
                      {VERDICT_LABELS[candidate.verdict]}
                    </Badge>
                    {played ? (
                      <Badge variant="outline" className="text-[0.6rem]">
                        Your move
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-[0.68rem] leading-relaxed">
                    {candidate.explanation}
                  </p>
                  <p className="text-[0.65rem] leading-relaxed text-muted-foreground">
                    Consequence: {candidate.strategicConsequence}
                  </p>
                </div>
              );
            })}
          </div>
          <div className="space-y-1.5 border-t border-border pt-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <TrendingUp className="size-3.5 text-primary" aria-hidden="true" />
              Strategic consequences
            </p>
            <p className="text-xs leading-relaxed">{feedback.strategicConsequence}</p>
            <ul className="space-y-1">
              {feedback.planPoints.map((point, index) => (
                <li key={index} className="flex items-start gap-2 text-xs leading-relaxed">
                  <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Hints
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[0.68rem]"
            disabled={Boolean(feedback) || hintsShown >= exercise.hints.length}
            onClick={() =>
              setHintsShown((value) =>
                Math.min(exercise.hints.length, value + 1),
              )
            }
          >
            <Lightbulb className="size-3" aria-hidden="true" />
            {hintsShown >= exercise.hints.length
              ? "All hints shown"
              : `Show hint (${hintsShown}/${exercise.hints.length})`}
          </Button>
        </div>
        {hintsShown > 0 ? (
          <ul className="space-y-1.5">
            {exercise.hints.slice(0, hintsShown).map((hint, index) => (
              <li
                key={index}
                className="rounded-lg border border-border/70 bg-muted/20 p-2 text-xs leading-relaxed"
              >
                {hint}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleReset}
          disabled={submitting}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          {feedback?.correct ? "Replay exercise" : feedback ? "Try again" : "Reset"}
        </Button>
        {feedback?.correct ? (
          exerciseIndex + 1 < exerciseCount ? (
            <Button
              type="button"
              size="sm"
              onClick={() => onSelectExercise(exerciseIndex + 1)}
            >
              Next exercise
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link href="/learn/chess-styles">
                Back to styles
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          )
        ) : null}
      </div>
    </div>
  );

  const panels: ChessWorkspacePanel[] = [
    {
      id: "practice-details",
      label: "Exercise hints & feedback",
      description: "Hints, candidate comparison, explanation, and reset",
      icon: <Lightbulb className="size-4" aria-hidden="true" />,
      content: sidePanel,
    },
    ...styleGuidePanels(style),
  ];

  return (
    <UniversalChessWorkspace
      fen={fen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      onMove={handleMove}
      interactive={!submitting && !feedback}
      lastMove={lastMove}
      showEvaluationBar={false}
      instruction={instruction}
      topBar={
        <StyleTopBar style={style} mode="practice" onModeChange={onModeChange} />
      }
      topBarActions={
        <VoiceCoachControl
          narrationText={practiceIntro.text}
          context={practiceIntro.context}
        />
      }
      controls={{
        onReset: handleReset,
        resetLabel: "Reset exercise",
      }}
      sidePanel={sidePanel}
      sidePanelTitle={
        <div className="space-y-0.5">
          <p className="text-sm font-semibold">
            {style.name} practice
          </p>
          <p className="text-xs text-muted-foreground">
            Exercise {exerciseIndex + 1} of {exerciseCount}
          </p>
        </div>
      }
      panels={panels}
      menuTitle="Style guide"
    />
  );
}
