export const INITIAL_PUZZLE_RATING = 1200;
export const MIN_PUZZLE_RATING = 400;
export const MAX_PUZZLE_RATING = 3000;

export const PUZZLE_RATING_METHOD =
  "Puzzle rating is a Chesslyte practice rating derived only from rated puzzle attempts; it is not an official FIDE, national, Lichess, or Chess.com rating. It uses an Elo expected score E = 1 / (1 + 10^((puzzleRating − userRating) / 400)), with score 1 for a solved puzzle and 0 for a failed attempt. K is 40 for the first 30 rated attempts, 32 through 100 rated attempts, and 24 thereafter. The rating change is round(K × (score − E)), always moves by at least 1 point in the appropriate direction, and is bounded to 400–3000. Only the first rated attempt on each puzzle counts toward rating; replays and all casual/Rush/Survival/theme/daily/custom/review attempts are recorded without changing the rating.";

export interface PuzzleRatingInput {
  currentRating: number;
  peakRating?: number;
  puzzleRating: number;
  solved: boolean;
  ratedAttempts: number;
}

export interface PuzzleRatingResult {
  before: number;
  after: number;
  rating: number;
  peakRating: number;
  delta: number;
  expected: number;
  kFactor: number;
}

export function expectedPuzzleScore(
  userRating: number,
  puzzleRating: number,
): number {
  return 1 / (1 + 10 ** ((puzzleRating - userRating) / 400));
}

export function kFactorForRatedAttempts(ratedAttempts: number): number {
  if (ratedAttempts < 30) return 40;
  if (ratedAttempts < 100) return 32;
  return 24;
}

export function clampPuzzleRating(rating: number): number {
  return Math.max(MIN_PUZZLE_RATING, Math.min(MAX_PUZZLE_RATING, Math.round(rating)));
}

export function applyPuzzleRating(input: PuzzleRatingInput): PuzzleRatingResult {
  const before = clampPuzzleRating(input.currentRating);
  const peak = clampPuzzleRating(Math.max(input.peakRating ?? before, before));
  const expected = expectedPuzzleScore(before, input.puzzleRating);
  const kFactor = kFactorForRatedAttempts(Math.max(0, input.ratedAttempts));
  const score = input.solved ? 1 : 0;
  let delta = Math.round(kFactor * (score - expected));
  if (input.solved && delta < 1) delta = 1;
  if (!input.solved && delta > -1) delta = -1;
  const after = clampPuzzleRating(before + delta);
  return {
    before,
    after,
    rating: after,
    peakRating: Math.max(peak, after),
    delta: after - before,
    expected,
    kFactor,
  };
}
