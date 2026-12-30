import { replayAcademyMoves } from "@/modules/academy/chess";
import type { CheckmatePracticeExercise } from "./types";

export interface CheckmateSolutionMove {
  uci: string;
  san: string;
}

export type CheckmateMoveEvaluation =
  | { kind: "invalid-prefix" }
  | { kind: "wrong"; move: string }
  | {
      kind: "correct-step";
      move: string;
      played: CheckmateSolutionMove;
      autoReply: CheckmateSolutionMove;
      matchedLine: number;
    }
  | {
      kind: "complete";
      move: string;
      played: CheckmateSolutionMove;
      solutionSan: string[];
      matchedLine: number;
    };

function normalizeUci(value: string): string {
  return value.trim().toLowerCase();
}

function solutionSequence(
  exercise: CheckmatePracticeExercise,
  line: readonly string[],
): CheckmateSolutionMove[] {
  const replay = replayAcademyMoves(exercise.fen, line);
  return replay.moves.map((move) => ({ uci: move.uci, san: move.san }));
}

/**
 * Validates a user's move against an exercise's verified solution lines.
 * `priorMoves` contains the full UCI move history so far (including automatic
 * opponent replies). The result distinguishes a stale sequence, a wrong move,
 * a correct intermediate step with the opponent reply, and a completed line.
 */
export function evaluateCheckmateMove(
  exercise: CheckmatePracticeExercise,
  priorMoves: readonly string[],
  move: string,
): CheckmateMoveEvaluation {
  const normalizedPrior = priorMoves.map(normalizeUci);
  const normalizedMove = normalizeUci(move);
  if (normalizedPrior.length % 2 !== 0) {
    return { kind: "invalid-prefix" };
  }
  const preparedLines = exercise.solutionLines
    .map((line) => solutionSequence(exercise, line))
    .filter((sequence) => sequence.length > 0);

  const prefixMatches = preparedLines
    .map((sequence, index) => ({ sequence, index }))
    .filter(({ sequence }) => {
      if (normalizedPrior.length >= sequence.length) return false;
      for (let i = 0; i < normalizedPrior.length; i += 1) {
        if (sequence[i]?.uci !== normalizedPrior[i]) return false;
      }
      return true;
    });
  if (prefixMatches.length === 0) {
    return { kind: "invalid-prefix" };
  }

  const matched = prefixMatches.filter(
    ({ sequence }) => sequence[normalizedPrior.length]?.uci === normalizedMove,
  );
  if (matched.length === 0) {
    return { kind: "wrong", move: normalizedMove };
  }

  const completion = matched.find(
    ({ sequence }) => normalizedPrior.length + 1 === sequence.length,
  );
  const first = completion ?? matched[0];
  const played = first.sequence[normalizedPrior.length];
  if (!played) return { kind: "invalid-prefix" };

  if (completion) {
    return {
      kind: "complete",
      move: normalizedMove,
      played,
      solutionSan: completion.sequence.map((item) => item.san),
      matchedLine: completion.index + 1,
    };
  }

  const reply = first.sequence[normalizedPrior.length + 1];
  if (!reply) return { kind: "invalid-prefix" };

  return {
    kind: "correct-step",
    move: normalizedMove,
    played,
    autoReply: reply,
    matchedLine: first.index + 1,
  };
}
