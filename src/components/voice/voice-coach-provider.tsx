"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import {
  normalizeVoiceSpeed,
  resolveVoiceId,
  type NarrationContext,
  type VoiceEngineStatus,
  type VoiceProviderConfig,
  type VoiceSettings,
  type VoiceSpeed,
} from "@/modules/voice-coach/types";
import {
  textToSpeechText,
  truncateForSpeech,
} from "@/modules/voice-coach/notation";
import { updateVoiceSettingsAction } from "@/server/actions/voice";

export interface VoiceSpeakOptions {
  context?: NarrationContext;
  /** Replace the current narration (default) or queue behind it. */
  interrupt?: boolean;
  /** Allow narration even while the global preference is off (voice preview). */
  force?: boolean;
  voiceId?: string;
  speed?: number;
}

export interface VoiceCoachContextValue {
  settings: VoiceSettings;
  config: VoiceProviderConfig;
  status: VoiceEngineStatus;
  /** True while narration is loading, playing, or paused. */
  isBusy: boolean;
  /** True only while narration is loading or actively playing. */
  isSpeaking: boolean;
  effectiveVoiceId: string | null;
  currentRawText: string | null;
  currentContext: NarrationContext | null;
  speak: (text: string, options?: VoiceSpeakOptions) => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
  togglePlayback: () => void;
  replay: () => void;
  preview: (text?: string, options?: { voiceId?: string; speed?: number }) => void;
  toggleEnabled: () => Promise<boolean>;
  setEnabled: (enabled: boolean) => Promise<boolean>;
  setVoiceId: (voiceId: string) => Promise<boolean>;
  setSpeed: (speed: number) => Promise<boolean>;
  updateSettings: (partial: Partial<VoiceSettings>) => Promise<boolean>;
}

const VoiceCoachContext = createContext<VoiceCoachContextValue | null>(null);

export const DEFAULT_VOICE_PREVIEW_TEXT =
  "Hello, I'm your Chesslyte coach. Let's study together. Nf3 develops the knight toward the centre.";

interface VoiceTask {
  rawText: string;
  spokenText: string;
  context: NarrationContext;
  voiceId: string | null;
  speed: VoiceSpeed;
  force: boolean;
}

const MAX_CLIENT_BLOB_CACHE = 64;

function browserSpeechAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function"
  );
}

function shallowSettingsEqual(a: VoiceSettings, b: VoiceSettings): boolean {
  return (
    a.enabled === b.enabled &&
    a.voiceId === b.voiceId &&
    a.speed === b.speed
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function pickBrowserVoice(): SpeechSynthesisVoice | null {
  try {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return null;
    return (
      voices.find((voice) => voice.lang.toLowerCase().startsWith("en") && voice.default) ??
      voices.find((voice) => voice.lang.toLowerCase().startsWith("en")) ??
      voices[0] ??
      null
    );
  } catch {
    return null;
  }
}

export function VoiceCoachProvider({
  initialSettings,
  config,
  children,
}: {
  initialSettings: VoiceSettings;
  config: VoiceProviderConfig;
  children: ReactNode;
}) {
  const normalizedInitial: VoiceSettings = {
    enabled: initialSettings.enabled,
    voiceId: initialSettings.voiceId,
    speed: normalizeVoiceSpeed(initialSettings.speed),
  };
  const [settings, setSettings] = useState<VoiceSettings>(normalizedInitial);
  const initialStatus: VoiceEngineStatus = {
    phase: "idle",
    engine: null,
    context: null,
    error: null,
  };
  const [status, setStatus] = useState<VoiceEngineStatus>(initialStatus);

  const settingsRef = useRef(settings);
  const configRef = useRef(config);
  const statusRef = useRef(status);
  const generationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const queueRef = useRef<VoiceTask[]>([]);
  const currentRef = useRef<VoiceTask | null>(null);
  const blobCacheRef = useRef<Map<string, Blob>>(new Map());
  const startTaskRef = useRef<(task: VoiceTask) => void>(() => {});
  const [currentRawText, setCurrentRawText] = useState<string | null>(null);
  const [currentContext, setCurrentContext] = useState<NarrationContext | null>(
    null,
  );

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const applyStatus = useCallback(
    (
      next:
        | VoiceEngineStatus
        | ((previous: VoiceEngineStatus) => VoiceEngineStatus),
    ) => {
      const value =
        typeof next === "function" ? next(statusRef.current) : next;
      statusRef.current = value;
      setStatus(value);
    },
    [],
  );

  const releaseAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const cancelBrowserSpeech = useCallback(() => {
    if (browserSpeechAvailable()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech cancellation failures.
      }
    }
    utteranceRef.current = null;
  }, []);

  const stopActive = useCallback(
    (clearQueue = true) => {
      generationRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      releaseAudio();
      cancelBrowserSpeech();
      if (clearQueue) queueRef.current = [];
      applyStatus({
        phase: "idle",
        engine: null,
        context: null,
        error: null,
      });
    },
    [applyStatus, cancelBrowserSpeech, releaseAudio],
  );

  const finishActive = useCallback(
    (generation: number) => {
      if (generation !== generationRef.current) return;
      releaseAudio();
      utteranceRef.current = null;
      const next = queueRef.current.shift();
      if (next) {
        // startTask is defined below through a ref to avoid circular closures.
        startTaskRef.current?.(next);
        return;
      }
      applyStatus((previous) => ({
        phase: "idle",
        engine: previous.engine,
        context: null,
        error: null,
      }));
    },
    [applyStatus, releaseAudio],
  );

  const browserSpeak = useCallback(
    (
      task: VoiceTask,
      generation: number,
      onUnavailable: (message: string) => void,
    ): boolean => {
      if (!browserSpeechAvailable()) {
        onUnavailable(
          "Browser speech synthesis is not available in this browser.",
        );
        return false;
      }
      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        const utterance = new SpeechSynthesisUtterance(task.spokenText);
        utterance.rate = task.speed;
        utterance.pitch = 1;
        utterance.lang = "en-US";
        const voice = pickBrowserVoice();
        if (voice) utterance.voice = voice;
        utterance.onend = () => {
          if (generation !== generationRef.current) return;
          utteranceRef.current = null;
          finishActive(generation);
        };
        utterance.onerror = (event) => {
          if (generation !== generationRef.current) return;
          if (event.error === "interrupted" || event.error === "canceled") {
            return;
          }
          utteranceRef.current = null;
          applyStatus({
            phase: "idle",
            engine: "browser",
            context: task.context,
            error: "Browser speech could not read this narration.",
          });
        };
        utteranceRef.current = utterance;
        applyStatus({
          phase: "playing",
          engine: "browser",
          context: task.context,
          error: null,
        });
        synth.speak(utterance);
        return true;
      } catch (error) {
        onUnavailable(errorMessage(error, "Browser speech could not start."));
        return false;
      }
    },
    [applyStatus, finishActive],
  );

  const playAudioBlob = useCallback(
    (blob: Blob, task: VoiceTask, generation: number) => {
      if (generation !== generationRef.current) return;
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      const audio = new Audio(url);
      audio.preload = "auto";
      audio.playbackRate = task.speed;
      // Preserve pitch for natural coaching speed changes where supported.
      const pitchPreservingAudio = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
      };
      if ("preservesPitch" in audio) {
        pitchPreservingAudio.preservesPitch = true;
      }
      audioRef.current = audio;
      audio.onended = () => {
        if (generation !== generationRef.current) return;
        finishActive(generation);
      };
      audio.onerror = () => {
        if (generation !== generationRef.current) return;
        releaseAudio();
        const fallback = configRef.current.fallbackToBrowser;
        if (fallback) {
          const played = browserSpeak(task, generation, (message) => {
            applyStatus({
              phase: "idle",
              engine: null,
              context: task.context,
              error: message,
            });
          });
          if (!played) return;
          return;
        }
        applyStatus({
          phase: "idle",
          engine: "ai",
          context: task.context,
          error: "Narration audio could not be played.",
        });
      };
      applyStatus({
        phase: "playing",
        engine: "ai",
        context: task.context,
        error: null,
      });
      void audio.play().catch((error: unknown) => {
        if (generation !== generationRef.current) return;
        if (
          error instanceof DOMException &&
          error.name === "NotAllowedError"
        ) {
          applyStatus({
            phase: "paused",
            engine: "ai",
            context: task.context,
            error: "Press play to start narration.",
          });
          return;
        }
        releaseAudio();
        if (configRef.current.fallbackToBrowser) {
          const played = browserSpeak(task, generation, (message) => {
            applyStatus({
              phase: "idle",
              engine: null,
              context: task.context,
              error: message,
            });
          });
          if (played) return;
        }
        applyStatus({
          phase: "idle",
          engine: "ai",
          context: task.context,
          error: "Narration audio could not be played.",
        });
      });
    },
    [applyStatus, browserSpeak, finishActive, releaseAudio],
  );

  const playBrowserFallback = useCallback(
    (task: VoiceTask, generation: number, fallbackMessage: string) => {
      const fallback = configRef.current.fallbackToBrowser;
      if (fallback) {
        const played = browserSpeak(task, generation, (message) => {
          applyStatus({
            phase: "idle",
            engine: null,
            context: task.context,
            error: message,
          });
        });
        if (played) return;
        return;
      }
      applyStatus({
        phase: "idle",
        engine: null,
        context: task.context,
        error: fallbackMessage,
      });
    },
    [applyStatus, browserSpeak],
  );

  const playAiSpeech = useCallback(
    async (task: VoiceTask, generation: number) => {
      const providerConfig = configRef.current;
      const voiceId =
        task.voiceId ??
        resolveVoiceId(
          providerConfig,
          settingsRef.current.voiceId,
        ) ??
        providerConfig.defaultVoiceId;
      if (!voiceId) {
        playBrowserFallback(
          task,
          generation,
          "No voice is configured for narration.",
        );
        return;
      }
      const modelKey = providerConfig.model ?? "";
      const cacheKey = `${modelKey}|${voiceId}|${task.spokenText}`;
      const cachedBlob = blobCacheRef.current.get(cacheKey);
      if (cachedBlob) {
        playAudioBlob(cachedBlob, task, generation);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      applyStatus({
        phase: "loading",
        engine: "ai",
        context: task.context,
        error: null,
      });
      try {
        const response = await fetch("/api/voice/speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: task.spokenText, voiceId }),
          signal: controller.signal,
        });
        if (generation !== generationRef.current) return;
        abortRef.current = null;
        if (!response.ok) {
          let message = "AI narration is currently unavailable.";
          try {
            const payload = (await response.json()) as { error?: unknown };
            if (typeof payload.error === "string" && payload.error.trim()) {
              message = payload.error;
            }
          } catch {
            // Ignore malformed error payloads.
          }
          playBrowserFallback(task, generation, message);
          return;
        }
        const blob = await response.blob();
        if (generation !== generationRef.current) return;
        if (blob.size === 0) {
          playBrowserFallback(
            task,
            generation,
            "The voice provider returned empty audio.",
          );
          return;
        }
        if (blobCacheRef.current.size >= MAX_CLIENT_BLOB_CACHE) {
          const oldestKey = blobCacheRef.current.keys().next().value;
          if (oldestKey) blobCacheRef.current.delete(oldestKey);
        }
        blobCacheRef.current.set(cacheKey, blob);
        playAudioBlob(blob, task, generation);
      } catch (error) {
        if (generation !== generationRef.current) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        abortRef.current = null;
        console.warn("AI narration request failed:", error);
        playBrowserFallback(
          task,
          generation,
          errorMessage(error, "AI narration is currently unavailable."),
        );
      }
    },
    [applyStatus, playAudioBlob, playBrowserFallback],
  );

  const startTask = useCallback(
    (task: VoiceTask) => {
      generationRef.current += 1;
      const generation = generationRef.current;
      currentRef.current = task;
      setCurrentRawText(task.rawText);
      setCurrentContext(task.context);
      const providerConfig = configRef.current;
      if (providerConfig.configured) {
        void playAiSpeech(task, generation);
        return;
      }
      if (!providerConfig.globallyEnabled) {
        applyStatus({
          phase: "idle",
          engine: null,
          context: task.context,
          error: "Voice narration is disabled on this server.",
        });
        return;
      }
      if (providerConfig.fallbackToBrowser && browserSpeechAvailable()) {
        browserSpeak(task, generation, (message) => {
          applyStatus({
            phase: "idle",
            engine: null,
            context: task.context,
            error: message,
          });
        });
        return;
      }
      applyStatus({
        phase: "idle",
        engine: null,
        context: task.context,
        error: providerConfig.fallbackToBrowser
          ? "Browser speech synthesis is not available in this browser."
          : "AI voice narration is not configured on this server.",
      });
    },
    [applyStatus, browserSpeak, playAiSpeech],
  );

  useEffect(() => {
    startTaskRef.current = startTask;
  }, [startTask]);

  const speak = useCallback(
    (text: string, options: VoiceSpeakOptions = {}) => {
      const rawText = text.replace(/\s+/g, " ").trim();
      if (!rawText) return;
      if (!settingsRef.current.enabled && !options.force) return;
      const providerConfig = configRef.current;
      const spokenText = truncateForSpeech(
        textToSpeechText(rawText),
        providerConfig.maxChars,
      );
      if (!spokenText) return;
      const task: VoiceTask = {
        rawText,
        spokenText,
        context: options.context ?? "study",
        voiceId: options.voiceId ?? null,
        speed: normalizeVoiceSpeed(
          options.speed ?? settingsRef.current.speed,
        ),
        force: Boolean(options.force),
      };
      if (options.interrupt === false) {
        queueRef.current.push(task);
        if (statusRef.current.phase === "idle") {
          const next = queueRef.current.shift();
          if (next) startTask(next);
        }
        return;
      }
      stopActive(true);
      startTask(task);
    },
    [startTask, stopActive],
  );

  const stop = useCallback(() => {
    stopActive(true);
  }, [stopActive]);

  const pause = useCallback(() => {
    const currentStatus = statusRef.current;
    if (currentStatus.phase !== "playing") return;
    if (currentStatus.engine === "browser") {
      if (browserSpeechAvailable()) {
        try {
          window.speechSynthesis.pause();
        } catch {
          // Ignore pause failures.
        }
      }
    } else {
      audioRef.current?.pause();
    }
    applyStatus({ ...currentStatus, phase: "paused" });
  }, [applyStatus]);

  const resume = useCallback(() => {
    const currentStatus = statusRef.current;
    if (currentStatus.phase !== "paused") return;
    if (currentStatus.engine === "browser") {
      if (browserSpeechAvailable()) {
        try {
          window.speechSynthesis.resume();
        } catch {
          // Ignore resume failures.
        }
      }
      applyStatus({ ...currentStatus, phase: "playing", error: null });
      return;
    }
    const audio = audioRef.current;
    if (!audio) {
      const task = currentRef.current;
      if (task) startTask(task);
      return;
    }
    void audio
      .play()
      .then(() => {
        applyStatus({ ...currentStatus, phase: "playing", error: null });
      })
      .catch(() => {
        applyStatus({
          ...currentStatus,
          phase: "paused",
          error: "Press play to start narration.",
        });
      });
  }, [applyStatus, startTask]);

  const togglePlayback = useCallback(() => {
    const phase = statusRef.current.phase;
    if (phase === "paused") {
      resume();
      return;
    }
    if (phase === "playing") {
      pause();
    }
  }, [pause, resume]);

  const replay = useCallback(() => {
    const task = currentRef.current;
    if (!task) return;
    speak(task.rawText, {
      context: task.context,
      voiceId: task.voiceId ?? undefined,
      speed: task.speed,
      force: task.force,
    });
  }, [speak]);

  const preview = useCallback(
    (text?: string, options?: { voiceId?: string; speed?: number }) => {
      speak(text?.trim() || DEFAULT_VOICE_PREVIEW_TEXT, {
        context: "study",
        force: true,
        voiceId: options?.voiceId,
        speed: options?.speed,
      });
    },
    [speak],
  );

  const updateSettings = useCallback(
    async (partial: Partial<VoiceSettings>): Promise<boolean> => {
      const previous = settingsRef.current;
      const next: VoiceSettings = {
        enabled: partial.enabled ?? previous.enabled,
        voiceId: partial.voiceId ?? previous.voiceId,
        speed: normalizeVoiceSpeed(partial.speed ?? previous.speed),
      };
      if (shallowSettingsEqual(previous, next)) return true;
      settingsRef.current = next;
      setSettings(next);
      if (!next.enabled) {
        stopActive(true);
      }
      try {
        const result = await updateVoiceSettingsAction({
          enabled: next.enabled,
          voiceId: next.voiceId,
          speed: next.speed,
        });
        if (!result.ok) {
          throw new Error(result.error);
        }
        return true;
      } catch (error) {
        settingsRef.current = previous;
        setSettings(previous);
        toast.error(errorMessage(error, "Could not save voice settings."));
        return false;
      }
    },
    [stopActive],
  );

  const setEnabled = useCallback(
    (enabled: boolean) => updateSettings({ enabled }),
    [updateSettings],
  );

  const toggleEnabled = useCallback(
    () => updateSettings({ enabled: !settingsRef.current.enabled }),
    [updateSettings],
  );

  const setVoiceId = useCallback(
    (voiceId: string) => updateSettings({ voiceId }),
    [updateSettings],
  );

  const setSpeed = useCallback(
    (speed: number) => {
      const normalized = normalizeVoiceSpeed(speed);
      if (audioRef.current) {
        audioRef.current.playbackRate = normalized;
      }
      return updateSettings({ speed: normalized });
    },
    [updateSettings],
  );

  useEffect(() => {
    return () => {
      generationRef.current += 1;
      abortRef.current?.abort();
      releaseAudio();
      if (browserSpeechAvailable()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cleanup failures.
        }
      }
    };
  }, [releaseAudio]);

  const effectiveVoiceId = useMemo(
    () => resolveVoiceId(config, settings.voiceId) ?? config.defaultVoiceId,
    [config, settings.voiceId],
  );

  const isBusy = status.phase !== "idle";
  const isSpeaking =
    status.phase === "loading" || status.phase === "playing";

  const value = useMemo<VoiceCoachContextValue>(
    () => ({
      settings,
      config,
      status,
      isBusy,
      isSpeaking,
      effectiveVoiceId,
      currentRawText,
      currentContext,
      speak,
      stop,
      pause,
      resume,
      togglePlayback,
      replay,
      preview,
      toggleEnabled,
      setEnabled,
      setVoiceId,
      setSpeed,
      updateSettings,
    }),
    [
      config,
      currentContext,
      currentRawText,
      effectiveVoiceId,
      isBusy,
      isSpeaking,
      pause,
      preview,
      replay,
      resume,
      setEnabled,
      setSpeed,
      setVoiceId,
      settings,
      speak,
      status,
      stop,
      toggleEnabled,
      togglePlayback,
      updateSettings,
    ],
  );

  return (
    <VoiceCoachContext.Provider value={value}>
      {children}
    </VoiceCoachContext.Provider>
  );
}

export function useVoiceCoach(): VoiceCoachContextValue {
  const context = useContext(VoiceCoachContext);
  if (!context) {
    throw new Error("useVoiceCoach must be used within a VoiceCoachProvider.");
  }
  return context;
}
