export type BoardThemeName = "forest" | "slate" | "walnut" | "ocean";

export interface BoardTheme {
  name: BoardThemeName;
  label: string;
  light: string;
  dark: string;
  lastMove: string;
  selected: string;
  legalMove: string;
  legalCapture: string;
  check: string;
  notationOnLight: string;
  notationOnDark: string;
  arrow: string;
}

export const BOARD_THEMES: Record<BoardThemeName, BoardTheme> = {
  forest: {
    name: "forest",
    label: "Forest",
    light: "#e9ead3",
    dark: "#6f8f68",
    lastMove: "rgba(246, 206, 86, 0.55)",
    selected: "rgba(250, 224, 110, 0.62)",
    legalMove: "rgba(20, 32, 24, 0.22)",
    legalCapture: "rgba(20, 32, 24, 0.3)",
    check: "radial-gradient(circle, rgba(220, 38, 38, 0.88) 0%, rgba(220, 38, 38, 0.42) 45%, transparent 72%)",
    notationOnLight: "#5f7d59",
    notationOnDark: "#eef0dd",
    arrow: "#1f7a4d",
  },
  slate: {
    name: "slate",
    label: "Slate",
    light: "#e2e6ea",
    dark: "#6d7d8c",
    lastMove: "rgba(246, 206, 86, 0.55)",
    selected: "rgba(250, 224, 110, 0.62)",
    legalMove: "rgba(18, 25, 34, 0.22)",
    legalCapture: "rgba(18, 25, 34, 0.3)",
    check: "radial-gradient(circle, rgba(220, 38, 38, 0.88) 0%, rgba(220, 38, 38, 0.42) 45%, transparent 72%)",
    notationOnLight: "#5d6c7a",
    notationOnDark: "#eef2f6",
    arrow: "#1f7a4d",
  },
  walnut: {
    name: "walnut",
    label: "Walnut",
    light: "#f0d9b5",
    dark: "#b58863",
    lastMove: "rgba(246, 206, 86, 0.55)",
    selected: "rgba(250, 224, 110, 0.62)",
    legalMove: "rgba(40, 25, 10, 0.22)",
    legalCapture: "rgba(40, 25, 10, 0.3)",
    check: "radial-gradient(circle, rgba(220, 38, 38, 0.88) 0%, rgba(220, 38, 38, 0.42) 45%, transparent 72%)",
    notationOnLight: "#9a6f4c",
    notationOnDark: "#f4e4cc",
    arrow: "#1f7a4d",
  },
  ocean: {
    name: "ocean",
    label: "Ocean",
    light: "#d8e8ee",
    dark: "#5c8aa4",
    lastMove: "rgba(246, 206, 86, 0.55)",
    selected: "rgba(250, 224, 110, 0.62)",
    legalMove: "rgba(12, 34, 46, 0.22)",
    legalCapture: "rgba(12, 34, 46, 0.3)",
    check: "radial-gradient(circle, rgba(220, 38, 38, 0.88) 0%, rgba(220, 38, 38, 0.42) 45%, transparent 72%)",
    notationOnLight: "#4f7b92",
    notationOnDark: "#e8f3f7",
    arrow: "#1f7a4d",
  },
};

export const BOARD_THEME_NAMES: readonly BoardThemeName[] = [
  "forest",
  "slate",
  "walnut",
  "ocean",
];
