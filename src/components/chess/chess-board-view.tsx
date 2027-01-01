"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Chessboard } from "react-chessboard";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getCheckedKingSquare,
  getLegalMoves,
  getStatusForFen,
  PROMOTION_PIECES,
  sideToMoveFromFen,
  type LegalMove,
  type MoveInput,
  type PromotionPiece,
} from "@/modules/chess/game";
import type { PieceColor, Square } from "@/modules/chess/types";
import { cn } from "@/lib/utils";
import {
  mergeAnnotations,
  type BoardAnnotations,
  type BoardArrow,
} from "@/modules/chess/annotations";
import { BoardAnnotationLayer } from "./board-annotation-layer";
import {
  BOARD_THEMES,
  boardThemeNameFromSetting,
  type BoardThemeName,
} from "./board-theme";
import {
  pieceSetNameFromSetting,
  piecesForSet,
  type PieceSetName,
} from "./board-pieces";
import {
  animationDurationForSpeed,
  useUserPreferences,
  type AnimationSpeedSetting,
} from "@/components/providers/user-preferences-provider";

const PROMOTION_SYMBOLS: Record<
  PromotionPiece,
  { white: string; black: string; label: string }
> = {
  queen: { white: "♕", black: "♛", label: "Queen" },
  rook: { white: "♖", black: "♜", label: "Rook" },
  bishop: { white: "♗", black: "♝", label: "Bishop" },
  knight: { white: "♘", black: "♞", label: "Knight" },
};

function pieceColorFromType(pieceType: string): PieceColor | null {
  if (pieceType.startsWith("w")) return "white";
  if (pieceType.startsWith("b")) return "black";
  return null;
}

export interface ChessBoardViewProps {
  fen: string;
  orientation?: "white" | "black";
  onMove?: (input: MoveInput) => boolean | void;
  interactive?: boolean;
  lastMove?: { from: Square; to: Square } | null;
  checkSquare?: Square | null;
  showCoordinates?: boolean;
  showAnimations?: boolean;
  boardTheme?: BoardThemeName;
  pieceSet?: PieceSetName;
  legalMoveIndicators?: boolean;
  highlightLastMove?: boolean;
  highlightCheck?: boolean;
  animationSpeed?: AnimationSpeedSetting;
  autoQueen?: boolean;
  soundEnabled?: boolean;
  /** Legacy arrow prop; rendered through the universal annotation layer. */
  arrows?: Array<{ startSquare: string; endSquare: string; color?: string }>;
  /** Universal annotation layer (arrows, highlights, piece markers, badges). */
  annotations?: BoardAnnotations | null;
  allowDrawingArrows?: boolean;
  className?: string;
  boardStyle?: CSSProperties;
  onMoveError?: (message: string) => void;
}

interface PendingPromotion {
  from: Square;
  to: Square;
  color: PieceColor;
  moves: LegalMove[];
}

export function ChessBoardView({
  fen,
  orientation,
  onMove,
  interactive = true,
  lastMove = null,
  checkSquare,
  showCoordinates,
  showAnimations,
  boardTheme,
  pieceSet,
  legalMoveIndicators,
  highlightLastMove,
  highlightCheck,
  animationSpeed,
  autoQueen,
  soundEnabled,
  arrows,
  annotations = null,
  allowDrawingArrows = false,
  className,
  boardStyle,
  onMoveError,
}: ChessBoardViewProps) {
  const preferences = useUserPreferences();
  const resolvedOrientation =
    orientation ??
    (preferences.boardOrientation === "BLACK" ? "black" : "white");
  const resolvedThemeName =
    boardTheme ?? boardThemeNameFromSetting(preferences.boardTheme);
  const resolvedPieceSet =
    pieceSet ?? pieceSetNameFromSetting(preferences.pieceSet);
  const resolvedShowCoordinates = showCoordinates ?? preferences.showCoordinates;
  const resolvedSpeed = animationSpeed ?? preferences.animationSpeed;
  const resolvedAnimations =
    showAnimations ?? resolvedSpeed !== "OFF";
  const resolvedShowLegalMoves =
    legalMoveIndicators ?? preferences.legalMoveIndicators;
  const resolvedHighlightLastMove =
    highlightLastMove ?? preferences.highlightLastMove;
  const resolvedHighlightCheck = highlightCheck ?? preferences.highlightCheck;
  const resolvedAutoQueen = autoQueen ?? preferences.autoQueen;
  const resolvedSoundEnabled = soundEnabled ?? preferences.soundEnabled;
  const theme = BOARD_THEMES[resolvedThemeName] ?? BOARD_THEMES.forest;
  const pieces = useMemo(() => piecesForSet(resolvedPieceSet), [resolvedPieceSet]);
  const animationDuration = animationDurationForSpeed(
    resolvedSpeed,
    resolvedAnimations,
  );
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragSource, setDragSource] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] =
    useState<PendingPromotion | null>(null);
  const promotionFocusRef = useRef<HTMLButtonElement | null>(null);

  const status = useMemo(() => getStatusForFen(fen), [fen]);
  const sideToMove = useMemo(() => sideToMoveFromFen(fen), [fen]);
  const derivedCheckSquare = useMemo(
    () => (status.isCheck ? getCheckedKingSquare(fen) : null),
    [fen, status.isCheck],
  );
  const effectiveCheckSquare =
    annotations?.checkSquare ?? (checkSquare === undefined ? derivedCheckSquare : checkSquare);

  const movesByFrom = useMemo(() => {
    const map = new Map<Square, LegalMove[]>();
    for (const move of getLegalMoves(fen)) {
      const list = map.get(move.from);
      if (list) list.push(move);
      else map.set(move.from, [move]);
    }
    return map;
  }, [fen]);

  const canInteract = interactive && Boolean(onMove) && !status.isGameOver;

  const [previousFen, setPreviousFen] = useState(fen);
  if (previousFen !== fen) {
    setPreviousFen(fen);
    setSelectedSquare(null);
    setDragSource(null);
    setPendingPromotion(null);
  }

  useEffect(() => {
    if (pendingPromotion) {
      promotionFocusRef.current?.focus();
    }
  }, [pendingPromotion]);

  const previousSoundFen = useRef(fen);
  useEffect(() => {
    if (previousSoundFen.current === fen) return;
    previousSoundFen.current = fen;
    if (!resolvedSoundEnabled || !interactive || typeof window === "undefined") {
      return;
    }
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return;
      const context = new AudioCtor();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.value = 320;
      gain.gain.setValueAtTime(0.035, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.07);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.075);
      oscillator.onended = () => {
        void context.close().catch(() => undefined);
      };
    } catch {
      // Audio is optional and must never interrupt play.
    }
  }, [fen, interactive, resolvedSoundEnabled]);

  useEffect(() => {
    if (!pendingPromotion) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPendingPromotion(null);
        setSelectedSquare(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingPromotion]);

  const attemptMove = useCallback(
    (input: MoveInput): boolean => {
      if (!canInteract || !onMove) return false;
      const accepted = onMove(input);
      if (accepted === false) {
        onMoveError?.("That move is not legal in this position.");
        return false;
      }
      setSelectedSquare(null);
      setDragSource(null);
      setPendingPromotion(null);
      return true;
    },
    [canInteract, onMove, onMoveError],
  );

  const handlePieceDrop = useCallback(
    ({
      sourceSquare,
      targetSquare,
      piece,
    }: {
      sourceSquare: string;
      targetSquare: string | null;
      piece: { pieceType: string };
    }): boolean => {
      setDragSource(null);
      if (!canInteract || !targetSquare) return false;
      const from = sourceSquare as Square;
      const to = targetSquare as Square;
      const pieceColor = pieceColorFromType(piece.pieceType);
      if (pieceColor && pieceColor !== sideToMove) {
        return false;
      }
      const candidates = (movesByFrom.get(from) ?? []).filter(
        (move) => move.to === to,
      );
      if (candidates.length === 0) return false;
      if (candidates.some((move) => move.isPromotion)) {
        if (resolvedAutoQueen) {
          return attemptMove({ from, to, promotion: "queen" });
        }
        setPendingPromotion({
          from,
          to,
          color: sideToMove,
          moves: candidates,
        });
        setSelectedSquare(from);
        return false;
      }
      return attemptMove({ from, to });
    },
    [attemptMove, canInteract, movesByFrom, resolvedAutoQueen, sideToMove],
  );

  const handleSquareClick = useCallback(
    ({
      square,
      piece,
    }: {
      square: string;
      piece: { pieceType: string } | null;
    }) => {
      if (!canInteract || pendingPromotion) return;
      const clicked = square as Square;

      if (selectedSquare) {
        if (selectedSquare === clicked) {
          setSelectedSquare(null);
          return;
        }
        const candidates = (movesByFrom.get(selectedSquare) ?? []).filter(
          (move) => move.to === clicked,
        );
        if (candidates.length > 0) {
          if (candidates.some((move) => move.isPromotion)) {
            if (resolvedAutoQueen) {
              attemptMove({
                from: selectedSquare,
                to: clicked,
                promotion: "queen",
              });
              return;
            }
            setPendingPromotion({
              from: selectedSquare,
              to: clicked,
              color: sideToMove,
              moves: candidates,
            });
            return;
          }
          attemptMove({ from: selectedSquare, to: clicked });
          return;
        }
        if (
          piece &&
          pieceColorFromType(piece.pieceType) === sideToMove &&
          (movesByFrom.get(clicked)?.length ?? 0) > 0
        ) {
          setSelectedSquare(clicked);
          return;
        }
        setSelectedSquare(null);
        return;
      }

      if (
        piece &&
        pieceColorFromType(piece.pieceType) === sideToMove &&
        (movesByFrom.get(clicked)?.length ?? 0) > 0
      ) {
        setSelectedSquare(clicked);
      }
    },
    [
      attemptMove,
      canInteract,
      movesByFrom,
      pendingPromotion,
      resolvedAutoQueen,
      selectedSquare,
      sideToMove,
    ],
  );

  const handleChoosePromotion = (promotion: PromotionPiece) => {
    if (!pendingPromotion) return;
    attemptMove({
      from: pendingPromotion.from,
      to: pendingPromotion.to,
      promotion,
    });
  };

  const activeSource = dragSource ?? selectedSquare;
  const activeMoves = useMemo(
    () => (activeSource ? movesByFrom.get(activeSource) ?? [] : []),
    [activeSource, movesByFrom],
  );

  const resolvedAnnotations = useMemo<BoardAnnotations>(() => {
    const legacyArrows: BoardArrow[] = (arrows ?? []).map((arrow) => ({
      from: arrow.startSquare as Square,
      to: arrow.endSquare as Square,
      color: arrow.color,
    }));
    const base = annotations ?? {};
    return mergeAnnotations(
      legacyArrows.length > 0 ? { arrows: legacyArrows } : null,
      base,
    );
  }, [annotations, arrows]);

  const squareStyles = useMemo(() => {
    const styles: Record<string, CSSProperties> = {};
    const ensure = (square: string) => {
      styles[square] ??= {};
      return styles[square];
    };

    if (lastMove && resolvedHighlightLastMove) {
      ensure(lastMove.from).backgroundColor = theme.lastMove;
      ensure(lastMove.to).backgroundColor = theme.lastMove;
    }
    if (activeSource) {
      ensure(activeSource).backgroundColor = theme.selected;
    }
    if (effectiveCheckSquare && resolvedHighlightCheck) {
      ensure(effectiveCheckSquare).backgroundImage = theme.check;
    }
    if (resolvedShowLegalMoves) {
      for (const move of activeMoves) {
        const squareStyle = ensure(move.to);
        if (move.isCapture) {
          squareStyle.backgroundImage = `radial-gradient(circle, transparent 0 60%, ${theme.legalCapture} 61% 70%, transparent 71%)`;
        } else {
          squareStyle.backgroundImage = `radial-gradient(circle, ${theme.legalMove} 0 21%, transparent 22%)`;
        }
      }
    }
    return styles;
  }, [
    activeMoves,
    activeSource,
    effectiveCheckSquare,
    lastMove,
    resolvedHighlightCheck,
    resolvedHighlightLastMove,
    resolvedShowLegalMoves,
    theme,
  ]);

  return (
    <div className={cn("relative aspect-square w-full select-none", className)}>
      <Chessboard
        options={{
          position: fen,
          boardOrientation: resolvedOrientation,
          pieces,
          showNotation: resolvedShowCoordinates,
          showAnimations: resolvedAnimations,
          animationDurationInMs: animationDuration,
          allowDragging: canInteract,
          allowDrawingArrows,
          allowDragOffBoard: false,
          darkSquareStyle: { backgroundColor: theme.dark },
          lightSquareStyle: { backgroundColor: theme.light },
          darkSquareNotationStyle: {
            color: theme.notationOnDark,
            fontSize: "0.72rem",
            fontWeight: 600,
          },
          lightSquareNotationStyle: {
            color: theme.notationOnLight,
            fontSize: "0.72rem",
            fontWeight: 600,
          },
          squareStyles,
          boardStyle: {
            borderRadius: "0.75rem",
            overflow: "hidden",
            ...boardStyle,
          },
          canDragPiece: ({ isSparePiece, piece, square }) => {
            if (!canInteract || isSparePiece || !square) return false;
            const squareKey = square as Square;
            return (
              pieceColorFromType(piece.pieceType) === sideToMove &&
              (movesByFrom.get(squareKey)?.length ?? 0) > 0
            );
          },
          onPieceDrop: handlePieceDrop,
          onSquareClick: handleSquareClick,
          onPieceDrag: ({ isSparePiece, square }) => {
            if (!isSparePiece && square) setDragSource(square as Square);
          },
          onPieceDragCancel: () => {
            setDragSource(null);
          },
        }}
      />
      <BoardAnnotationLayer
        annotations={resolvedAnnotations}
        orientation={resolvedOrientation}
      />

      {pendingPromotion ? (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-black/45 p-4 backdrop-blur-[1px]"
          role="presentation"
          onClick={() => {
            setPendingPromotion(null);
            setSelectedSquare(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choose a promotion piece"
            className="w-full max-w-xs rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Promote pawn to</p>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Cancel promotion"
                onClick={() => {
                  setPendingPromotion(null);
                  setSelectedSquare(null);
                }}
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {PROMOTION_PIECES.map((piece, index) => (
                <button
                  key={piece}
                  ref={index === 0 ? promotionFocusRef : undefined}
                  type="button"
                  onClick={() => handleChoosePromotion(piece)}
                  className="flex flex-col items-center gap-1 rounded-xl border border-border bg-background p-2 text-3xl leading-none transition-colors hover:border-primary/50 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Promote to ${PROMOTION_SYMBOLS[piece].label}`}
                >
                  <span aria-hidden="true">
                    {PROMOTION_SYMBOLS[piece][pendingPromotion.color]}
                  </span>
                  <span className="text-[0.68rem] font-medium uppercase tracking-wide text-muted-foreground">
                    {PROMOTION_SYMBOLS[piece].label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {status.isGameOver ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center">
          <div className="flex items-center gap-2 rounded-full border border-border bg-background/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-sm backdrop-blur">
            <Check className="size-3.5 text-primary" aria-hidden="true" />
            {status.label}
          </div>
        </div>
      ) : null}
    </div>
  );
}
