"use client";

import { defaultPieces } from "react-chessboard";
import type { CapturedMaterial } from "@/modules/chess/game";
import type { PieceType } from "@/modules/chess/types";
import { cn } from "@/lib/utils";

const PIECE_KEY: Record<PieceType, string> = {
  pawn: "P",
  knight: "N",
  bishop: "B",
  rook: "R",
  queen: "Q",
  king: "K",
};

const PIECE_LABEL: Record<PieceType, string> = {
  pawn: "pawn",
  knight: "knight",
  bishop: "bishop",
  rook: "rook",
  queen: "queen",
  king: "king",
};

function CapturedRow({
  label,
  pieces,
  color,
  advantage,
}: {
  label: string;
  pieces: readonly PieceType[];
  /** Color of the captured pieces (opposite of the capturer). */
  color: "white" | "black";
  advantage?: number;
}) {
  const prefix = color === "white" ? "w" : "b";
  return (
    <div className="flex min-h-6 items-center gap-2">
      <span className="w-11 shrink-0 text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center">
        {pieces.length === 0 ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : (
          pieces.map((piece, index) => {
            const renderPiece = defaultPieces[`${prefix}${PIECE_KEY[piece]}`];
            const PieceSvg = renderPiece;
            return (
              <span
                key={`${piece}-${index}`}
                className="-ml-1.5 inline-flex size-5 items-center justify-center first:ml-0"
                title={PIECE_LABEL[piece]}
              >
                {PieceSvg ? (
                  <PieceSvg svgStyle={{ width: "100%", height: "100%" }} />
                ) : (
                  <span aria-hidden="true">•</span>
                )}
                <span className="sr-only">{PIECE_LABEL[piece]}</span>
              </span>
            );
          })
        )}
      </div>
      {advantage && advantage > 0 ? (
        <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
          +{advantage}
        </span>
      ) : null}
    </div>
  );
}

export function CapturedPieces({
  captured,
  className,
}: {
  captured: CapturedMaterial;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <CapturedRow
        label="White"
        pieces={captured.byWhite}
        color="black"
        advantage={captured.whiteAdvantage}
      />
      <CapturedRow
        label="Black"
        pieces={captured.byBlack}
        color="white"
        advantage={-captured.whiteAdvantage}
      />
    </div>
  );
}
