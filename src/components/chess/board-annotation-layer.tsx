"use client";

import {
  AlertTriangle,
  BookOpen,
  Check,
  CircleDot,
  HelpCircle,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import {
  ANNOTATION_COLORS,
  arrowGeometry,
  squareToGrid,
  type BoardAnnotations,
  type BoardSquareBadge,
} from "@/modules/chess/annotations";
import type { BoardSide } from "@/modules/chess/orientation";
import { cn } from "@/lib/utils";

export interface BoardAnnotationLayerProps {
  annotations?: BoardAnnotations | null;
  orientation?: BoardSide;
  className?: string;
}

function badgeColors(badge: BoardSquareBadge): {
  background: string;
  color: string;
} {
  if (badge.color) {
    return {
      background: badge.color,
      color: badge.textColor ?? "#ffffff",
    };
  }
  const tone = badge.tone ?? "info";
  if (tone === "book") {
    return { background: "#fef3c7", color: "#92400e" };
  }
  if (tone === "good") {
    return { background: "#e2e8f0", color: "#334155" };
  }
  return {
    background: ANNOTATION_COLORS[tone],
    color: badge.textColor ?? "#ffffff",
  };
}

function BadgeIcon({ badge }: { badge: BoardSquareBadge }) {
  const className = "size-[0.65em]";
  switch (badge.icon) {
    case "sparkles":
      return <Sparkles className={className} aria-hidden="true" />;
    case "star":
      return <Star className={cn(className, "fill-current")} aria-hidden="true" />;
    case "check":
      return <Check className={className} aria-hidden="true" />;
    case "book":
      return <BookOpen className={className} aria-hidden="true" />;
    case "alert":
      return <AlertTriangle className={className} aria-hidden="true" />;
    case "x":
      return <X className={className} aria-hidden="true" />;
    case "question":
      return <HelpCircle className={className} aria-hidden="true" />;
    case "dots":
      return <CircleDot className={className} aria-hidden="true" />;
    default:
      return badge.symbol ? (
        <span aria-hidden="true">{badge.symbol}</span>
      ) : null;
  }
}

const BADGE_POSITION_CLASS: Record<
  NonNullable<BoardSquareBadge["position"]>,
  string
> = {
  "top-right": "right-[3%] top-[2%]",
  "top-left": "left-[3%] top-[2%]",
  "bottom-right": "bottom-[2%] right-[3%]",
  "bottom-left": "bottom-[2%] left-[3%]",
};

/**
 * Orientation-aware overlay for arrows, square/piece highlights and move
 * classification badges. It is purely presentational and never intercepts
 * pointer events, so dragging and clicking pieces is unaffected.
 */
export function BoardAnnotationLayer({
  annotations,
  orientation = "white",
  className,
}: BoardAnnotationLayerProps) {
  if (!annotations) return null;
  const arrows = annotations.arrows ?? [];
  const highlights = annotations.highlights ?? [];
  const pieceHighlights = annotations.pieceHighlights ?? [];
  const badges = annotations.badges ?? [];
  const checkSquare = annotations.checkSquare ?? null;
  if (
    arrows.length === 0 &&
    highlights.length === 0 &&
    pieceHighlights.length === 0 &&
    badges.length === 0 &&
    !checkSquare
  ) {
    return null;
  }

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-10 select-none overflow-hidden rounded-xl",
        className,
      )}
      aria-hidden="true"
      style={{ containerType: "size" }}
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 8 8"
        preserveAspectRatio="none"
      >
        {checkSquare ? (
          <rect
            x={squareToGrid(checkSquare, orientation).col}
            y={squareToGrid(checkSquare, orientation).row}
            width={1}
            height={1}
            fill="rgba(220, 38, 38, 0.42)"
          />
        ) : null}

        {highlights.map((highlight, index) => {
          const { col, row } = squareToGrid(highlight.square, orientation);
          return (
            <rect
              key={`highlight-${highlight.square}-${index}`}
              x={col}
              y={row}
              width={1}
              height={1}
              fill={highlight.color ?? "#f6ce56"}
              opacity={highlight.opacity ?? 0.45}
            />
          );
        })}

        {pieceHighlights.map((highlight, index) => {
          const { col, row } = squareToGrid(highlight.square, orientation);
          const color = highlight.color ?? "#facc15";
          if (highlight.style === "glow") {
            return (
              <circle
                key={`piece-${highlight.square}-${index}`}
                cx={col + 0.5}
                cy={row + 0.5}
                r={0.46}
                fill="none"
                stroke={color}
                strokeWidth={0.09}
                opacity={0.85}
              />
            );
          }
          return (
            <circle
              key={`piece-${highlight.square}-${index}`}
              cx={col + 0.5}
              cy={row + 0.5}
              r={0.4}
              fill="none"
              stroke={color}
              strokeWidth={0.075}
              opacity={0.95}
            />
          );
        })}

        {arrows.map((arrow, index) => {
          const geometry = arrowGeometry(arrow.from, arrow.to, orientation);
          const color = arrow.color ?? ANNOTATION_COLORS.info;
          return (
            <g key={`arrow-${arrow.from}-${arrow.to}-${index}`} opacity={arrow.opacity ?? 0.86}>
              <line
                x1={geometry.x1}
                y1={geometry.y1}
                x2={geometry.x2}
                y2={geometry.y2}
                stroke={color}
                strokeWidth={arrow.width ?? 0.1}
                strokeLinecap="round"
              />
              <polygon points={geometry.headPoints} fill={color} />
            </g>
          );
        })}
      </svg>

      {badges.map((badge, index) => {
        const { col, row } = squareToGrid(badge.square, orientation);
        const colors = badgeColors(badge);
        return (
          <div
            key={`badge-${badge.square}-${badge.label}-${index}`}
            className="pointer-events-none absolute"
            style={{
              left: `${col * 12.5}%`,
              top: `${row * 12.5}%`,
              width: "12.5%",
              height: "12.5%",
            }}
            title={badge.label}
          >
            <span
              className={cn(
                "absolute flex size-[44%] items-center justify-center rounded-full border border-white/80 text-[2.1cqw] font-bold leading-none shadow-md",
                BADGE_POSITION_CLASS[badge.position ?? "top-right"],
              )}
              style={{
                backgroundColor: colors.background,
                color: colors.color,
              }}
            >
              <BadgeIcon badge={badge} />
            </span>
          </div>
        );
      })}
    </div>
  );
}
