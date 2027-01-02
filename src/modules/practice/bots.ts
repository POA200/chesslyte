/**
 * Bot opponents for the Practice page. Each bot maps an estimated Elo rating
 * to a Stockfish configuration: weaker bots search shallowly and occasionally
 * pick a random legal move, mid-strength bots use Stockfish's Elo limiter, and
 * the strongest bots are capped near the top of the engine's Elo range.
 */

export type BotAccent =
  | "emerald"
  | "sky"
  | "indigo"
  | "violet"
  | "amber"
  | "rose"
  | "teal"
  | "slate";

export interface BotEngineProfile {
  /** Stockfish Skill Level (0-20). */
  skillLevel: number;
  /**
   * Optional strength cap passed to Stockfish's `UCI_LimitStrength`/`UCI_Elo`
   * options (engine range 1320-3190).
   */
  elo?: number;
  /** Maximum search depth in plies. */
  depth: number;
  /** Maximum search time per move in milliseconds. */
  movetimeMs: number;
  /** Probability (0-1) of choosing a random legal move over the engine move. */
  randomMoveChance: number;
}

export interface BotProfile {
  id: string;
  name: string;
  initials: string;
  /** Estimated playing strength shown in the UI. */
  elo: number;
  tier: string;
  description: string;
  accent: BotAccent;
  engine: BotEngineProfile;
}

export const PRACTICE_BOTS: readonly BotProfile[] = [
  {
    id: "pawn-pip",
    name: "Pawn Pip",
    initials: "PP",
    elo: 400,
    tier: "First steps",
    description:
      "Just learning the pieces. Plays almost at random and leaves pieces hanging.",
    accent: "emerald",
    engine: { skillLevel: 0, depth: 1, movetimeMs: 120, randomMoveChance: 0.65 },
  },
  {
    id: "knight-nibbles",
    name: "Knight Nibbles",
    initials: "NN",
    elo: 700,
    tier: "Beginner",
    description:
      "Knows the rules and grabs loose pieces, but misses simple tactics.",
    accent: "teal",
    engine: { skillLevel: 0, depth: 1, movetimeMs: 180, randomMoveChance: 0.45 },
  },
  {
    id: "bishop-bea",
    name: "Bishop Bea",
    initials: "BB",
    elo: 1000,
    tier: "Casual",
    description:
      "Sees one or two moves ahead and punishes obvious mistakes.",
    accent: "sky",
    engine: { skillLevel: 0, depth: 2, movetimeMs: 250, randomMoveChance: 0.22 },
  },
  {
    id: "club-carl",
    name: "Club Carl",
    initials: "CC",
    elo: 1300,
    tier: "Club player",
    description:
      "Steady club-level play with a rating cap. Punishes careless moves.",
    accent: "indigo",
    engine: { skillLevel: 20, elo: 1320, depth: 3, movetimeMs: 350, randomMoveChance: 0 },
  },
  {
    id: "expert-eva",
    name: "Expert Eva",
    initials: "EE",
    elo: 1600,
    tier: "Tournament",
    description:
      "Sharp tactics and dependable technique at tournament strength.",
    accent: "violet",
    engine: { skillLevel: 20, elo: 1600, depth: 5, movetimeMs: 450, randomMoveChance: 0 },
  },
  {
    id: "master-max",
    name: "Master Max",
    initials: "MM",
    elo: 1900,
    tier: "Expert",
    description:
      "Strong calculation, active pieces, and clean endgame technique.",
    accent: "amber",
    engine: { skillLevel: 20, elo: 1900, depth: 6, movetimeMs: 550, randomMoveChance: 0 },
  },
  {
    id: "rook-rita",
    name: "Rook Rita",
    initials: "RR",
    elo: 2200,
    tier: "Master",
    description:
      "Deep calculation with strong strategic plans. Bring your best game.",
    accent: "rose",
    engine: { skillLevel: 20, elo: 2200, depth: 8, movetimeMs: 650, randomMoveChance: 0 },
  },
  {
    id: "engine-titan",
    name: "Engine Titan",
    initials: "ET",
    elo: 2800,
    tier: "Maximum",
    description:
      "Near full-strength Stockfish with deep search. Beating it is a real achievement.",
    accent: "slate",
    engine: { skillLevel: 20, elo: 2800, depth: 10, movetimeMs: 750, randomMoveChance: 0 },
  },
];

export const BOT_ACCENT_CLASSES: Record<
  BotAccent,
  { avatar: string; badge: string; bar: string }
> = {
  emerald: {
    avatar:
      "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
    badge:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    bar: "bg-emerald-500",
  },
  teal: {
    avatar:
      "bg-teal-500/15 text-teal-700 ring-teal-500/30 dark:text-teal-300",
    badge: "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    bar: "bg-teal-500",
  },
  sky: {
    avatar: "bg-sky-500/15 text-sky-700 ring-sky-500/30 dark:text-sky-300",
    badge: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    bar: "bg-sky-500",
  },
  indigo: {
    avatar:
      "bg-indigo-500/15 text-indigo-700 ring-indigo-500/30 dark:text-indigo-300",
    badge:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    bar: "bg-indigo-500",
  },
  violet: {
    avatar:
      "bg-violet-500/15 text-violet-700 ring-violet-500/30 dark:text-violet-300",
    badge:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    bar: "bg-violet-500",
  },
  amber: {
    avatar:
      "bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-300",
    badge:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  rose: {
    avatar: "bg-rose-500/15 text-rose-700 ring-rose-500/30 dark:text-rose-300",
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    bar: "bg-rose-500",
  },
  slate: {
    avatar:
      "bg-slate-500/15 text-slate-700 ring-slate-500/30 dark:text-slate-300",
    badge:
      "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
    bar: "bg-slate-500",
  },
};

export function getBotById(id: string): BotProfile | undefined {
  return PRACTICE_BOTS.find((bot) => bot.id === id);
}

export function botStrengthPercent(elo: number): number {
  const weakest = PRACTICE_BOTS[0]?.elo ?? 400;
  const strongest = PRACTICE_BOTS[PRACTICE_BOTS.length - 1]?.elo ?? 2800;
  const ratio = (elo - weakest) / (strongest - weakest);
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100);
}

export interface BotSearchOptions {
  skillLevel: number;
  depth: number;
  movetimeMs: number;
  multiPV: number;
  limitStrength?: boolean;
  elo?: number;
}

/**
 * Converts a bot profile into Stockfish search options. Compact devices cap
 * depth and thinking time so bots stay responsive on phones and low-core CPUs.
 */
export function botSearchOptions(
  bot: BotProfile,
  compact = false,
): BotSearchOptions {
  const { skillLevel, elo, depth, movetimeMs } = bot.engine;
  const cappedDepth = compact ? Math.max(1, Math.min(depth, 5)) : depth;
  const cappedMovetime = compact ? Math.min(movetimeMs, 450) : movetimeMs;
  return {
    skillLevel,
    depth: cappedDepth,
    movetimeMs: cappedMovetime,
    multiPV: 1,
    ...(elo !== undefined ? { limitStrength: true, elo } : {}),
  };
}

const UCI_MOVE_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Picks the bot's move for a position. With probability `randomMoveChance` the
 * bot plays a random legal move; otherwise it plays the first engine candidate
 * that is legal in the position, falling back to a legal move when the engine
 * result is missing or unusable.
 */
export function chooseBotMove(input: {
  legalMoves: readonly string[];
  engineMoves?: readonly string[];
  randomMoveChance: number;
  random?: () => number;
}): string | null {
  const legal: string[] = [];
  const legalSet = new Set<string>();
  for (const raw of input.legalMoves) {
    const move = raw.trim().toLowerCase();
    if (!UCI_MOVE_PATTERN.test(move) || legalSet.has(move)) continue;
    legalSet.add(move);
    legal.push(move);
  }
  if (legal.length === 0) return null;

  const candidates: string[] = [];
  for (const raw of input.engineMoves ?? []) {
    const move = raw.trim().toLowerCase();
    if (legalSet.has(move) && !candidates.includes(move)) {
      candidates.push(move);
    }
  }

  const chance = clampUnit(input.randomMoveChance);
  const roll = clampUnit((input.random ?? Math.random)());

  if (candidates.length === 0) {
    if (chance > 0) {
      const index = Math.min(
        legal.length - 1,
        Math.floor(roll * legal.length),
      );
      return legal[index] ?? legal[0]!;
    }
    return legal[0]!;
  }
  if (chance > 0 && roll < chance) {
    const index = Math.min(
      legal.length - 1,
      Math.floor((roll / chance) * legal.length),
    );
    return legal[index] ?? legal[0]!;
  }
  return candidates[0]!;
}
