import { buildLearningLineSession } from "@/modules/learning/builders";
import { sideToMoveFromFen } from "@/modules/chess/game";
import type { LearningSessionDefinition } from "@/modules/learning/types";
import type { CheckmatePatternDefinition } from "./types";

export type CheckmatePatternSessionInput = Pick<
  CheckmatePatternDefinition,
  | "slug"
  | "name"
  | "tagline"
  | "description"
  | "startFen"
  | "moves"
  | "annotations"
  | "kind"
  | "pieceCoordination"
  | "difficulty"
  | "sourceName"
  | "sourceLicense"
> & { sourceUrl?: string | null };

export function buildCheckmatePatternSession(
  pattern: CheckmatePatternSessionInput,
): LearningSessionDefinition {
  const userSide = sideToMoveFromFen(pattern.startFen);
  const moves = pattern.moves.map((san, index) => ({
    san,
    text:
      pattern.annotations.find((annotation) => annotation.ply === index + 1)
        ?.text ?? pattern.tagline,
  }));
  return buildLearningLineSession({
    lessonKey: `checkmate-pattern:${pattern.slug}`,
    module: "checkmate-patterns",
    title: pattern.name,
    subtitle: pattern.tagline,
    description: pattern.description,
    startFen: pattern.startFen,
    userSide,
    moves,
    hints: [
      pattern.kind === "attacking-motif"
        ? "This is an attacking sacrifice motif, not a guaranteed checkmate."
        : "Follow the forcing checks in the verified line.",
      `Piece coordination: ${pattern.pieceCoordination.slice(0, 150)}`,
    ],
    includeIntroStep: true,
    introTitle: pattern.name,
    introText: pattern.description,
    sourceName: pattern.sourceName,
    sourceUrl: pattern.sourceUrl ?? undefined,
    sourceLicense: pattern.sourceLicense,
    metadata: {
      difficulty: pattern.difficulty,
      kind:
        pattern.kind === "attacking-motif"
          ? "Attacking motif"
          : "Checkmate pattern",
    },
  });
}
