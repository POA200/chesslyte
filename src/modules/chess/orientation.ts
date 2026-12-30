export type BoardSide = "white" | "black";

export type OrientationMode = "auto" | "manual";

export interface BoardOrientationState {
  /** The side the board should orient toward when no manual override is active. */
  autoSide: BoardSide;
  /** A user-selected side that overrides automatic orientation until reset. */
  manualSide: BoardSide | null;
}

export function oppositeBoardSide(side: BoardSide): BoardSide {
  return side === "white" ? "black" : "white";
}

export function createBoardOrientationState(
  autoSide: BoardSide = "white",
): BoardOrientationState {
  return { autoSide, manualSide: null };
}

export function resolveBoardOrientation(
  state: BoardOrientationState,
): BoardSide {
  return state.manualSide ?? state.autoSide;
}

export function orientationMode(
  state: BoardOrientationState,
): OrientationMode {
  return state.manualSide ? "manual" : "auto";
}

/**
 * Updates the automatic side while preserving an explicit manual flip. The
 * board should never move randomly on its own once the user has taken control.
 */
export function setAutomaticBoardSide(
  state: BoardOrientationState,
  autoSide: BoardSide,
): BoardOrientationState {
  if (state.autoSide === autoSide) return state;
  return { ...state, autoSide };
}

export function flipBoardOrientation(
  state: BoardOrientationState,
): BoardOrientationState {
  const current = resolveBoardOrientation(state);
  return { ...state, manualSide: oppositeBoardSide(current) };
}

export function returnToAutomaticOrientation(
  state: BoardOrientationState,
): BoardOrientationState {
  if (state.manualSide === null) return state;
  return { ...state, manualSide: null };
}

/** Normalises chess colours, FEN letters, and Prisma enum values. */
export function boardSideFromColor(
  color: BoardSide | "w" | "b" | "WHITE" | "BLACK" | null | undefined,
  fallback: BoardSide = "white",
): BoardSide {
  if (!color) return fallback;
  switch (color) {
    case "white":
    case "w":
    case "WHITE":
      return "white";
    case "black":
    case "b":
    case "BLACK":
      return "black";
    default:
      return fallback;
  }
}
