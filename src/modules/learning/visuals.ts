import type { BoardAnnotations } from "@/modules/chess/annotations";
import type { LearningSessionState } from "./types";

/**
 * Computes the annotations that should be visible for the current learning
 * state. Training and practice show instructional arrows; mastery hides all
 * visual hints until the learner explicitly requests a hint.
 */
export function annotationsForLearningState(
  state: LearningSessionState,
): BoardAnnotations {
  const step = state.definition.steps[state.stepIndex];
  if (!step || !step.move) return {};
  if (state.mode === "training") {
    return {
      arrows: step.arrows,
      highlights: step.squareHighlights,
      pieceHighlights: step.pieceHighlights,
    };
  }
  if (state.mode === "practice") {
    // Keep the instructional arrow visible in practice mode. Highlight the
    // piece that should move on the source square.
    return {
      arrows: step.arrows,
      highlights: state.hintVisible
        ? step.squareHighlights
        : step.squareHighlights.map((item) =>
            item.square === step.move!.from
              ? { ...item, opacity: 0.4 }
              : item,
          ),
      pieceHighlights: [
        {
          square: step.move.from,
          color: "#f59e0b",
          style: "ring",
        },
      ],
    };
  }
  if (!state.hintVisible) return {};
  return {
    arrows: step.arrows,
    highlights: step.squareHighlights,
    pieceHighlights: [
      {
        square: step.move.from,
        color: "#f59e0b",
        style: "ring",
      },
    ],
  };
}
