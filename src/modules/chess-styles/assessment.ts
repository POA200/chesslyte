import type {
  ChessStyleDefinition,
  ChessStyleExercise,
  ChessStyleId,
  StyleAssessmentExercise,
  StyleAssessmentExerciseClient,
  StyleExerciseClient,
  StyleProfileSummary,
  StyleTendency,
  TendencyResult,
} from "./types";

export const TENDENCY_META: Record<
  StyleTendency,
  {
    label: string;
    description: string;
    styleId: ChessStyleId;
    styleName: string;
  }
> = {
  tactical: {
    label: "Tactical",
    description:
      "Your choices leaned toward concrete calculation, forcing moves, and immediate tactical opportunities.",
    styleId: "tactical",
    styleName: "Tactical",
  },
  positional: {
    label: "Positional",
    description:
      "Your choices leaned toward improving pieces, pawn structure, restricting the opponent, and long-term advantages.",
    styleId: "positional",
    styleName: "Positional",
  },
  aggressive: {
    label: "Aggressive",
    description:
      "Your choices leaned toward active attacks, initiative, open lines, and pressure on the opposing king.",
    styleId: "aggressive",
    styleName: "Aggressive",
  },
  defensive: {
    label: "Defensive",
    description:
      "Your choices leaned toward prophylaxis, defensive resources, simplification, and minimizing risk.",
    styleId: "defensive",
    styleName: "Defensive",
  },
  endgame: {
    label: "Endgame-oriented",
    description:
      "Your choices leaned toward favorable exchanges, simplification, king activity, and endgame preparation.",
    styleId: "endgame-oriented",
    styleName: "Endgame-Oriented",
  },
};

export const STYLE_PROFILE_DISCLAIMER =
  "These results describe playing tendencies suggested by your choices in the assessment positions. They are not fixed labels, predictions, or judgments about your personality, and tendencies can change with experience and practice.";

export function styleExerciseUserSide(
  exercise: Pick<ChessStyleExercise, "fen" | "userSide">,
): "WHITE" | "BLACK" {
  if (exercise.userSide) return exercise.userSide;
  const parts = exercise.fen.trim().split(/\s+/);
  return parts[1] === "b" ? "BLACK" : "WHITE";
}

export function toClientStyleExercise(
  style: ChessStyleDefinition,
  exercise: ChessStyleExercise,
): StyleExerciseClient {
  return {
    id: exercise.id,
    styleId: style.id,
    styleSlug: style.id,
    styleName: style.name,
    title: exercise.title,
    prompt: exercise.prompt,
    fen: exercise.fen,
    userSide: styleExerciseUserSide(exercise),
    hints: exercise.hints,
    candidates: exercise.candidateMoves.map((candidate) => ({
      san: candidate.san,
    })),
  };
}

export function toClientAssessmentExercise(
  exercise: StyleAssessmentExercise,
): StyleAssessmentExerciseClient {
  const userSide =
    exercise.userSide ??
    (exercise.fen.trim().split(/\s+/)[1] === "b" ? "BLACK" : "WHITE");
  return {
    slug: exercise.slug,
    title: exercise.title,
    prompt: exercise.prompt,
    fen: exercise.fen,
    userSide,
    choices: exercise.choices.map((choice) => ({
      id: choice.id,
      label: choice.label,
      description: choice.description,
    })),
  };
}

export function computeTendencyResults(
  responses: readonly { weights: Record<string, number> }[],
): TendencyResult[] {
  const totals: Record<StyleTendency, number> = {
    tactical: 0,
    positional: 0,
    aggressive: 0,
    defensive: 0,
    endgame: 0,
  };
  for (const response of responses) {
    for (const tendency of Object.keys(totals) as StyleTendency[]) {
      const value = Number(response.weights?.[tendency] ?? 0);
      if (Number.isFinite(value) && value > 0) {
        totals[tendency] += value;
      }
    }
  }
  const grandTotal = Object.values(totals).reduce((sum, value) => sum + value, 0);
  if (grandTotal <= 0) return [];

  const rawShares = (Object.keys(totals) as StyleTendency[]).map((tendency) => {
    const exact = (totals[tendency] / grandTotal) * 100;
    return {
      tendency,
      exact,
      share: Math.floor(exact),
    };
  });
  let remaining = 100 - rawShares.reduce((sum, item) => sum + item.share, 0);
  const byRemainder = [...rawShares].sort((a, b) => {
    const fractionA = a.exact - Math.floor(a.exact);
    const fractionB = b.exact - Math.floor(b.exact);
    if (fractionB !== fractionA) return fractionB - fractionA;
    return b.tendency.localeCompare(a.tendency);
  });
  for (let index = 0; index < byRemainder.length && remaining > 0; index += 1) {
    const item = byRemainder[index % byRemainder.length];
    if (item) {
      item.share += 1;
      remaining -= 1;
    }
  }

  return rawShares
    .map((item) => {
      const meta = TENDENCY_META[item.tendency];
      return {
        tendency: item.tendency,
        label: meta.label,
        share: item.share,
        weightedScore: totals[item.tendency],
        description: meta.description,
        styleId: meta.styleId,
        styleName: meta.styleName,
      };
    })
    .sort((a, b) => b.share - a.share || a.label.localeCompare(b.label));
}

export function buildStyleProfileSummary(
  responses: readonly { weights: Record<string, number> }[],
  totalExercises: number,
): StyleProfileSummary {
  const results = computeTendencyResults(responses);
  const weakerAreas = [...results]
    .sort(
      (a, b) =>
        a.share - b.share ||
        a.tendency.localeCompare(b.tendency),
    )
    .slice(0, 2);
  return {
    completed: totalExercises > 0 && responses.length >= totalExercises,
    answered: responses.length,
    total: totalExercises,
    results,
    weakerAreas,
    disclaimer: STYLE_PROFILE_DISCLAIMER,
  };
}
