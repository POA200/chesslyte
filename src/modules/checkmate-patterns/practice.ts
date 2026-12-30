import {
  buildIdentifyOptions,
} from "./content-parse";
import type {
  CheckmateExerciseType,
  CheckmatePatternDefinition,
  CheckmatePracticeExercise,
  CheckmatePracticeExerciseClient,
} from "./types";

export const CHECKMATE_EXERCISE_TYPE_LABELS: Record<
  CheckmateExerciseType,
  string
> = {
  "identify-pattern": "Identify the pattern",
  "find-mating-move": "Find the mating move",
  "complete-combination": "Complete the combination",
  "mate-in-1": "Find mate in 1",
  "mate-in-2": "Find mate in 2",
  "mate-in-3": "Find mate in 3",
  "advanced-mating-net": "Advanced mating net",
  "attacking-sacrifice": "Attacking sacrifice motif",
};

export const CHECKMATE_PRACTICE_FILTERS: readonly {
  id: string;
  label: string;
  types: readonly CheckmateExerciseType[];
}[] = [
  {
    id: "all",
    label: "All exercises",
    types: [
      "identify-pattern",
      "find-mating-move",
      "complete-combination",
      "mate-in-1",
      "mate-in-2",
      "mate-in-3",
      "advanced-mating-net",
      "attacking-sacrifice",
    ],
  },
  {
    id: "identify-pattern",
    label: "Identify the pattern",
    types: ["identify-pattern"],
  },
  {
    id: "find-mating-move",
    label: "Find the mating move",
    types: ["find-mating-move"],
  },
  {
    id: "complete-combination",
    label: "Complete the combination",
    types: ["complete-combination"],
  },
  {
    id: "mate-in-1",
    label: "Mate in 1",
    types: ["mate-in-1"],
  },
  {
    id: "mate-in-2",
    label: "Mate in 2",
    types: ["mate-in-2"],
  },
  {
    id: "mate-in-3",
    label: "Mate in 3",
    types: ["mate-in-3"],
  },
  {
    id: "advanced-mating-net",
    label: "Advanced nets & motifs",
    types: ["advanced-mating-net", "attacking-sacrifice"],
  },
];

export function getExerciseUserSide(
  exercise: CheckmatePracticeExercise,
): "WHITE" | "BLACK" {
  if (exercise.userSide) return exercise.userSide;
  const parts = exercise.fen.trim().split(/\s+/);
  return parts[1] === "b" ? "BLACK" : "WHITE";
}

export function toClientExercise(
  pattern: CheckmatePatternDefinition,
  exercise: CheckmatePracticeExercise,
  allPatterns: readonly CheckmatePatternDefinition[],
): CheckmatePracticeExerciseClient {
  const isIdentify = exercise.type === "identify-pattern";
  return {
    id: exercise.id,
    patternSlug: pattern.slug,
    // Identification exercises must not reveal the answer through the title or
    // labels before the learner has chosen an option.
    patternName: isIdentify ? "Pattern recognition" : pattern.name,
    difficulty: pattern.difficulty,
    type: exercise.type,
    title: isIdentify ? "Identify the mating pattern" : exercise.title,
    prompt: exercise.prompt,
    fen: exercise.fen,
    userSide: getExerciseUserSide(exercise),
    hints: exercise.hints,
    options: isIdentify
      ? buildIdentifyOptions(pattern, allPatterns)
      : undefined,
    isMotif: exercise.type === "attacking-sacrifice" ? true : undefined,
  };
}

export function buildPracticeSummary(
  patterns: readonly CheckmatePatternDefinition[],
): {
  totalExercises: number;
  exercisesByType: Record<CheckmateExerciseType, number>;
} {
  const exercisesByType: Record<CheckmateExerciseType, number> = {
    "identify-pattern": 0,
    "find-mating-move": 0,
    "complete-combination": 0,
    "mate-in-1": 0,
    "mate-in-2": 0,
    "mate-in-3": 0,
    "advanced-mating-net": 0,
    "attacking-sacrifice": 0,
  };
  let totalExercises = 0;
  for (const pattern of patterns) {
    for (const exercise of pattern.practiceExercises) {
      totalExercises += 1;
      exercisesByType[exercise.type] += 1;
    }
  }
  return { totalExercises, exercisesByType };
}
