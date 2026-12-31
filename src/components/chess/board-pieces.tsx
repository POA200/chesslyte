"use client";

import type { CSSProperties } from "react";
import { defaultPieces, type PieceRenderObject } from "react-chessboard";

export type PieceSetName = "classic" | "modern" | "minimal" | "wood";

export type PieceSetSetting = "CLASSIC" | "MODERN" | "MINIMAL" | "WOOD";

export const PIECE_SET_OPTIONS: ReadonlyArray<{
  value: PieceSetSetting;
  label: string;
  description: string;
}> = [
  { value: "CLASSIC", label: "Classic", description: "Traditional chess piece drawings." },
  { value: "MODERN", label: "Modern", description: "Bold filled silhouettes." },
  { value: "MINIMAL", label: "Minimal", description: "Clean flat monochrome pieces." },
  { value: "WOOD", label: "Wood", description: "Warm wood-inspired pieces." },
];

const SETTING_TO_NAME: Record<string, PieceSetName> = {
  CLASSIC: "classic",
  MODERN: "modern",
  MINIMAL: "minimal",
  WOOD: "wood",
  classic: "classic",
  modern: "modern",
  minimal: "minimal",
  wood: "wood",
};

export function pieceSetNameFromSetting(
  setting: string | null | undefined,
): PieceSetName {
  if (!setting) return "classic";
  return SETTING_TO_NAME[setting] ?? "classic";
}

const FILLED_GLYPHS: Record<string, string> = {
  wK: "♚",
  wQ: "♛",
  wR: "♜",
  wB: "♝",
  wN: "♞",
  wP: "♟",
  bK: "♚",
  bQ: "♛",
  bR: "♜",
  bB: "♝",
  bN: "♞",
  bP: "♟",
};

const OUTLINE_GLYPHS: Record<string, string> = {
  wK: "♔",
  wQ: "♕",
  wR: "♖",
  wB: "♗",
  wN: "♘",
  wP: "♙",
  bK: "♚",
  bQ: "♛",
  bR: "♜",
  bB: "♝",
  bN: "♞",
  bP: "♟",
};

interface Palette {
  white: string;
  black: string;
  whiteStroke?: string;
  blackStroke?: string;
  fontWeight?: number;
}

function glyphPieces(glyphs: Record<string, string>, palette: Palette): PieceRenderObject {
  const pieces: PieceRenderObject = {};
  for (const key of Object.keys(glyphs)) {
    const isWhite = key.startsWith("w");
    pieces[key] = (props?: {
      fill?: string;
      square?: string;
      svgStyle?: CSSProperties;
    }) => {
      const color = isWhite ? palette.white : palette.black;
      const stroke = isWhite ? palette.whiteStroke : palette.blackStroke;
      return (
        <span
          aria-hidden="true"
          style={{
            alignItems: "center",
            justifyContent: "center",
            display: "flex",
            width: "100%",
            height: "100%",
            fontSize: "clamp(1.65rem, 4.5vw, 2.7rem)",
            lineHeight: 1,
            fontWeight: palette.fontWeight ?? 400,
            color,
            ...(stroke
              ? { WebkitTextStroke: `0.03em ${stroke}`, paintOrder: "stroke fill" }
              : {}),
            userSelect: "none",
            ...props?.svgStyle,
          }}
        >
          {glyphs[key]}
        </span>
      );
    };
  }
  return pieces;
}

const MODERN_PIECES = glyphPieces(FILLED_GLYPHS, {
  white: "#f8fafc",
  black: "#1f2937",
  whiteStroke: "#1f2937",
  blackStroke: "#0b1220",
  fontWeight: 700,
});

const MINIMAL_PIECES = glyphPieces(OUTLINE_GLYPHS, {
  white: "#ffffff",
  black: "#111827",
  whiteStroke: "#111827",
  blackStroke: "#111827",
  fontWeight: 400,
});

const WOOD_PIECES = glyphPieces(FILLED_GLYPHS, {
  white: "#f5e6cf",
  black: "#5b3a1e",
  whiteStroke: "#6b4423",
  blackStroke: "#2e1b0c",
  fontWeight: 700,
});

const PIECE_SET_MAP: Record<PieceSetName, PieceRenderObject> = {
  classic: defaultPieces,
  modern: MODERN_PIECES,
  minimal: MINIMAL_PIECES,
  wood: WOOD_PIECES,
};

export function piecesForSet(name: PieceSetName): PieceRenderObject {
  return PIECE_SET_MAP[name] ?? defaultPieces;
}
