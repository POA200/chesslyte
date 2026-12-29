"use client";

import { Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CapturedPieces } from "@/components/chess/captured-pieces";
import type { CapturedMaterial, GameStatus } from "@/modules/chess/game";
import type { OpeningMatch } from "@/modules/analysis/openings";
import { cn } from "@/lib/utils";

function castlingLabel(castling: string): string {
  if (castling === "-" || !castling) return "None";
  const parts: string[] = [];
  if (castling.includes("K")) parts.push("White kingside");
  if (castling.includes("Q")) parts.push("White queenside");
  if (castling.includes("k")) parts.push("Black kingside");
  if (castling.includes("q")) parts.push("Black queenside");
  return parts.join(" · ") || "None";
}

export interface PositionInfoPanelProps {
  fen: string;
  status: GameStatus;
  opening: OpeningMatch | null;
  captured: CapturedMaterial;
  lineLength: number;
  className?: string;
}

export function PositionInfoPanel({
  fen,
  status,
  opening,
  captured,
  lineLength,
  className,
}: PositionInfoPanelProps) {
  const parts = fen.trim().split(/\s+/);
  const sideToMove = parts[1] === "b" ? "Black" : "White";
  const castling = parts[2] ?? "-";
  const enPassant = parts[3] ?? "-";
  const halfmove = parts[4] ?? "0";
  const fullmove = parts[5] ?? "1";

  const rows = [
    { label: "Side to move", value: sideToMove },
    { label: "Status", value: status.label },
    { label: "Castling", value: castlingLabel(castling) },
    {
      label: "En passant",
      value: enPassant === "-" ? "None" : enPassant,
    },
    { label: "Halfmove clock", value: halfmove },
    { label: "Fullmove number", value: fullmove },
    { label: "Moves in line", value: String(lineLength) },
  ];

  return (
    <Card size="sm" className={cn("shadow-none", className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Info className="size-4 text-primary" aria-hidden="true" />
          Position information
        </CardTitle>
        <CardDescription>
          Details for the position currently shown on the board.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Opening
          </p>
          {opening ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="rounded-full font-mono text-[0.68rem]">
                {opening.eco}
              </Badge>
              <span className="text-sm font-medium">{opening.name}</span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Not matched in the built-in opening book.
            </p>
          )}
        </div>

        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="text-right font-medium text-foreground">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Captured material
          </p>
          <CapturedPieces captured={captured} />
        </div>

        <div className="space-y-1.5 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            FEN
          </p>
          <p className="break-all rounded-lg bg-muted/60 p-2 font-mono text-[0.68rem] leading-relaxed text-muted-foreground select-all">
            {fen}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
