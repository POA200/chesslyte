export type BoardThemeName =
  | "forest"
  | "brown"
  | "blue"
  | "purple"
  | "gray"
  | "wood"
  | "tournament"
  | "minimal"
  | "slate"
  | "walnut"
  | "ocean";

export type BoardThemeSetting =
  | "FOREST"
  | "BROWN"
  | "BLUE"
  | "PURPLE"
  | "GRAY"
  | "WOOD"
  | "TOURNAMENT"
  | "MINIMAL"
  | "SLATE"
  | "WALNUT"
  | "OCEAN";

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

const CHECK_GRADIENT =
  "radial-gradient(circle, rgba(220, 38, 38, 0.88) 0%, rgba(220, 38, 38, 0.42) 45%, transparent 72%)";

function makeTheme(
  name: BoardThemeName,
  label: string,
  light: string,
  dark: string,
  notationOnLight: string,
  notationOnDark: string,
  options?: { legalBase?: string; arrow?: string },
): BoardTheme {
  const legalBase = options?.legalBase ?? "20, 32, 24";
  return {
    name,
    label,
    light,
    dark,
    lastMove: "rgba(246, 206, 86, 0.55)",
    selected: "rgba(250, 224, 110, 0.62)",
    legalMove: `rgba(${legalBase}, 0.22)`,
    legalCapture: `rgba(${legalBase}, 0.3)`,
    check: CHECK_GRADIENT,
    notationOnLight,
    notationOnDark,
    arrow: options?.arrow ?? "#1f7a4d",
  };
}

export const BOARD_THEMES: Record<BoardThemeName, BoardTheme> = {
  forest: makeTheme("forest", "Classic green", "#eeeed2", "#769656", "#6a7f4f", "#eef2dc"),
  brown: makeTheme("brown", "Brown", "#f0d9b5", "#b58863", "#9a6f4c", "#f4e4cc", { legalBase: "40, 25, 10" }),
  blue: makeTheme("blue", "Blue", "#dee3e6", "#8ca2ad", "#5d6c7a", "#eef2f6", { legalBase: "18, 25, 34", arrow: "#1f5f8b" }),
  purple: makeTheme("purple", "Purple", "#efe6f5", "#8f6aa8", "#6f5583", "#f3ecf8", { legalBase: "35, 20, 45", arrow: "#6d3fa0" }),
  gray: makeTheme("gray", "Gray", "#e8e8e8", "#8a8a8a", "#666666", "#f5f5f5", { legalBase: "25, 25, 25", arrow: "#4b5563" }),
  wood: makeTheme("wood", "Wood", "#e8cfa6", "#9a6a3f", "#7a5630", "#f6e8d2", { legalBase: "55, 35, 15", arrow: "#7c4a1e" }),
  tournament: makeTheme("tournament", "Tournament", "#f4f4ee", "#5b7f63", "#5c6f5f", "#eef4ee", { legalBase: "22, 36, 26", arrow: "#1f6b45" }),
  minimal: makeTheme("minimal", "Minimal", "#fafafa", "#d4d4d8", "#71717a", "#3f3f46", { legalBase: "24, 24, 27", arrow: "#27272a" }),
  // Legacy theme names kept so older saved settings continue to render sensibly.
  slate: makeTheme("slate", "Slate (legacy)", "#e2e6ea", "#6d7d8c", "#5d6c7a", "#eef2f6", { legalBase: "18, 25, 34" }),
  walnut: makeTheme("walnut", "Walnut (legacy)", "#f0d9b5", "#b58863", "#9a6f4c", "#f4e4cc", { legalBase: "40, 25, 10" }),
  ocean: makeTheme("ocean", "Ocean (legacy)", "#d8e8ee", "#5c8aa4", "#4f7b92", "#e8f3f7", { legalBase: "12, 34, 46" }),
};

export const BOARD_THEME_OPTIONS: ReadonlyArray<{
  value: BoardThemeSetting;
  label: string;
  description: string;
}> = [
  { value: "FOREST", label: "Classic green", description: "Soft cream and forest green." },
  { value: "BROWN", label: "Brown", description: "Warm brown and parchment." },
  { value: "BLUE", label: "Blue", description: "Cool blue and light grey." },
  { value: "PURPLE", label: "Purple", description: "Muted violet and lavender." },
  { value: "GRAY", label: "Gray", description: "Neutral stone and white." },
  { value: "WOOD", label: "Wood", description: "Rich wooden tones." },
  { value: "TOURNAMENT", label: "Tournament", description: "High-contrast classic green." },
  { value: "MINIMAL", label: "Minimal", description: "Near-monochrome and modern." },
];

const SETTING_TO_NAME: Record<string, BoardThemeName> = {
  FOREST: "forest",
  BROWN: "brown",
  BLUE: "blue",
  PURPLE: "purple",
  GRAY: "gray",
  WOOD: "wood",
  TOURNAMENT: "tournament",
  MINIMAL: "minimal",
  SLATE: "slate",
  WALNUT: "walnut",
  OCEAN: "ocean",
  forest: "forest",
  brown: "brown",
  blue: "blue",
  purple: "purple",
  gray: "gray",
  wood: "wood",
  tournament: "tournament",
  minimal: "minimal",
  slate: "slate",
  walnut: "walnut",
  ocean: "ocean",
};

export function boardThemeNameFromSetting(
  setting: string | null | undefined,
): BoardThemeName {
  if (!setting) return "forest";
  return SETTING_TO_NAME[setting] ?? "forest";
}

export const BOARD_THEME_NAMES: readonly BoardThemeName[] = [
  "forest",
  "brown",
  "blue",
  "purple",
  "gray",
  "wood",
  "tournament",
  "minimal",
];
