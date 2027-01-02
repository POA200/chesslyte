"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type PlaybackSpeed = 0.5 | 1 | 1.5 | 2;

export interface PlaybackSpeedOption {
  value: PlaybackSpeed;
  label: string;
  delayMs: number;
}

export const PLAYBACK_SPEED_OPTIONS: readonly PlaybackSpeedOption[] = [
  { value: 0.5, label: "0.5×", delayMs: 1600 },
  { value: 1, label: "1×", delayMs: 900 },
  { value: 1.5, label: "1.5×", delayMs: 600 },
  { value: 2, label: "2×", delayMs: 350 },
] as const;

export function playbackDelayForSpeed(speed: PlaybackSpeed): number {
  return (
    PLAYBACK_SPEED_OPTIONS.find((option) => option.value === speed)?.delayMs ??
    900
  );
}

export interface UseMovePlaybackArgs {
  currentPly: number;
  totalPlies: number;
  onGoToPly: (ply: number) => void;
  defaultSpeed?: PlaybackSpeed;
  disabled?: boolean;
  /** Pause automatic advance while narration is speaking (Voice Coach). */
  hold?: boolean;
  /** Changing this key pauses playback (e.g. a different game or lesson). */
  resetKey?: string | number;
}

export interface UseMovePlaybackResult {
  playing: boolean;
  speed: PlaybackSpeed;
  setSpeed: (speed: PlaybackSpeed) => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  /** Manual navigation wrapper: pauses playback before moving. */
  goToPly: (ply: number) => void;
  first: () => void;
  previous: () => void;
  next: () => void;
  last: () => void;
}

/**
 * Shared playback controller for move sequences. Stops at the end of the
 * sequence, pauses on manual navigation, and exposes configurable speeds.
 */
export function useMovePlayback({
  currentPly,
  totalPlies,
  onGoToPly,
  defaultSpeed = 1,
  disabled = false,
  hold = false,
  resetKey,
}: UseMovePlaybackArgs): UseMovePlaybackResult {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(defaultSpeed);
  const onGoToPlyRef = useRef(onGoToPly);
  const currentPlyRef = useRef(currentPly);
  const totalPliesRef = useRef(totalPlies);

  useEffect(() => {
    onGoToPlyRef.current = onGoToPly;
  }, [onGoToPly]);

  useEffect(() => {
    currentPlyRef.current = currentPly;
  }, [currentPly]);

  useEffect(() => {
    totalPliesRef.current = totalPlies;
  }, [totalPlies]);

  useEffect(() => {
    queueMicrotask(() => setPlaying(false));
  }, [resetKey]);

  useEffect(() => {
    if (disabled || totalPlies <= 0) queueMicrotask(() => setPlaying(false));
  }, [disabled, totalPlies]);

  useEffect(() => {
    if (
      !playing ||
      disabled ||
      hold ||
      totalPlies <= 0 ||
      currentPly >= totalPlies
    ) {
      return;
    }
    const timer = setTimeout(() => {
      const nextPly = Math.min(
        totalPliesRef.current,
        currentPlyRef.current + 1,
      );
      if (nextPly >= totalPliesRef.current) {
        setPlaying(false);
      }
      onGoToPlyRef.current(nextPly);
    }, playbackDelayForSpeed(speed));
    return () => clearTimeout(timer);
  }, [currentPly, disabled, hold, playing, speed, totalPlies]);

  const pause = useCallback(() => setPlaying(false), []);

  const play = useCallback(() => {
    if (disabled || totalPliesRef.current <= 0) return;
    if (currentPlyRef.current >= totalPliesRef.current) {
      onGoToPlyRef.current(0);
    }
    setPlaying(true);
  }, [disabled]);

  const toggle = useCallback(() => {
    if (playing) setPlaying(false);
    else play();
  }, [play, playing]);

  const goToPly = useCallback((ply: number) => {
    setPlaying(false);
    onGoToPlyRef.current(ply);
  }, []);

  const first = useCallback(() => goToPly(0), [goToPly]);
  const previous = useCallback(
    () => goToPly(Math.max(0, currentPlyRef.current - 1)),
    [goToPly],
  );
  const next = useCallback(
    () =>
      goToPly(
        Math.min(totalPliesRef.current, currentPlyRef.current + 1),
      ),
    [goToPly],
  );
  const last = useCallback(
    () => goToPly(totalPliesRef.current),
    [goToPly],
  );

  return useMemo(
    () => ({
      playing,
      speed,
      setSpeed,
      play,
      pause,
      toggle,
      goToPly,
      first,
      previous,
      next,
      last,
    }),
    [first, goToPly, last, next, pause, play, playing, previous, speed, toggle],
  );
}
