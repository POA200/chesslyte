import { normalizeReviewSettings, type GameReview, type ReviewSettings } from "./review";
import type { MoveInput } from "@/modules/chess/game";

export const REVIEW_CACHE_VERSION = "chesslyte-review-v1";
export const REVIEW_CACHE_LIMIT = 16;

export interface ReviewCacheStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface ReviewCacheEntry {
  version: string;
  key: string;
  savedAt: string;
  review: GameReview;
}

function fnv1a(input: string): string {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export interface ReviewCacheKeyInput {
  initialFen: string;
  moves: readonly MoveInput[];
  settings?: Partial<ReviewSettings>;
}

/**
 * Stable cache key for a reviewed game and its relevant settings. The same
 * game/depth/settings combination reuses the saved analysis instead of
 * recalculating it.
 */
export function buildReviewCacheKey(input: ReviewCacheKeyInput): string {
  const settings = normalizeReviewSettings(input.settings ?? {});
  const signature = {
    v: REVIEW_CACHE_VERSION,
    initialFen: input.initialFen.trim(),
    moves: input.moves.map(
      (move) =>
        `${move.from}${move.to}${move.promotion ?? ""}`,
    ),
    settings: {
      depth: settings.depth,
      movetimeMs: settings.movetimeMs,
      inaccuracy: settings.inaccuracyThresholdCp,
      mistake: settings.mistakeThresholdCp,
      blunder: settings.blunderThresholdCp,
      winning: settings.winningThresholdCp,
    },
  };
  return `${REVIEW_CACHE_VERSION}:${fnv1a(JSON.stringify(signature))}`;
}

const INDEX_KEY = `${REVIEW_CACHE_VERSION}:index`;

function defaultStorage(): ReviewCacheStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readCachedReview(
  key: string,
  storage: ReviewCacheStorage | null = defaultStorage(),
): GameReview | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReviewCacheEntry>;
    if (parsed.version !== REVIEW_CACHE_VERSION || !parsed.review) return null;
    if (parsed.key && parsed.key !== key) return null;
    return parsed.review as GameReview;
  } catch {
    return null;
  }
}

export function writeCachedReview(
  key: string,
  review: GameReview,
  storage: ReviewCacheStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    const entry: ReviewCacheEntry = {
      version: REVIEW_CACHE_VERSION,
      key,
      savedAt: new Date().toISOString(),
      review,
    };
    storage.setItem(key, JSON.stringify(entry));
    const indexRaw = storage.getItem(INDEX_KEY);
    const index = indexRaw ? (JSON.parse(indexRaw) as string[]) : [];
    const nextIndex = [key, ...index.filter((item) => item !== key)];
    while (nextIndex.length > REVIEW_CACHE_LIMIT) {
      const removed = nextIndex.pop();
      if (removed) storage.removeItem?.(removed);
    }
    storage.setItem(INDEX_KEY, JSON.stringify(nextIndex));
  } catch {
    // Storage may be full or unavailable; caching is best-effort.
  }
}

export function reviewFingerprint(
  initialFen: string,
  moves: readonly { uci: string }[],
): string {
  return `${initialFen}|${moves.map((move) => move.uci).join(" ")}`;
}
