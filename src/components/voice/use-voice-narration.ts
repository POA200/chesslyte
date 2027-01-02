"use client";

import { useEffect, useRef } from "react";
import type { NarrationContext } from "@/modules/voice-coach/types";
import { useVoiceCoach } from "./voice-coach-provider";

export interface UseVoiceNarrationOptions {
  /** Changes whenever a fresh narration should be spoken (step, mode, etc.). */
  key?: string | number;
  context: NarrationContext;
  enabled?: boolean;
  /** Keep narration running when this hook unmounts (rare; nested screens). */
  keepOnUnmount?: boolean;
}

/**
 * Shared narration hook: speaks the current cue when it changes and the
 * learner's global Voice Coach preference is enabled. Turning the preference
 * on replays the current cue; rapid navigation interrupts older speech.
 */
export function useVoiceNarration(
  text: string | null | undefined,
  options: UseVoiceNarrationOptions,
) {
  const voice = useVoiceCoach();
  const effectiveEnabled = options.enabled ?? voice.settings.enabled;
  const lastKeyRef = useRef<string | number | null>(null);

  useEffect(() => {
    if (!text || !text.trim()) {
      lastKeyRef.current = null;
      return;
    }
    if (!effectiveEnabled) {
      lastKeyRef.current = null;
      return;
    }
    const key = options.key ?? text;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;
    voice.speak(text, { context: options.context });
  }, [effectiveEnabled, options.context, options.key, text, voice]);

  useEffect(() => {
    if (options.keepOnUnmount) return;
    return () => {
      lastKeyRef.current = null;
      voice.stop();
    };
    // Stop any narration when the owning screen unmounts. The refs above keep
    // the cleanup from re-running for unrelated renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return voice;
}
