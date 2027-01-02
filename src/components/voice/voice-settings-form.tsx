"use client";

import { useEffect, useMemo } from "react";
import { Check, Loader2, Play, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  NARRATION_CONTEXT_LABELS,
  VOICE_SPEED_OPTIONS,
  resolveVoiceId,
  type VoiceStatusData,
} from "@/modules/voice-coach/types";
import { cn } from "@/lib/utils";
import { DEFAULT_VOICE_PREVIEW_TEXT, useVoiceCoach } from "./voice-coach-provider";

export function VoiceSettingsForm({ status }: { status: VoiceStatusData }) {
  const voice = useVoiceCoach();
  const { settings, config, status: engineStatus } = voice;
  const stopVoice = voice.stop;
  useEffect(() => () => stopVoice(), [stopVoice]);
  const activeVoiceId = useMemo(
    () => resolveVoiceId(config, settings.voiceId),
    [config, settings.voiceId],
  );
  const previewing = engineStatus.phase !== "idle";
  const providerReady = config.configured;
  const browserFallbackReady = config.fallbackToBrowser;

  const statusTone = providerReady
    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
    : browserFallbackReady && config.globallyEnabled
      ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100"
      : "border-destructive/40 bg-destructive/10 text-destructive";

  const statusMessage = !config.globallyEnabled
    ? "Voice narration is disabled on this server. Ask the administrator to set VOICE_TTS_ENABLED=\"true\"."
    : providerReady
      ? `AI voice narration is configured with ${config.providerLabel} using ${config.model ?? "the configured model"}. Audio is cached so repeated lessons do not pay for the same narration twice. If the provider rejects a request (for example speech-model access is disabled in the provider console), ${
          browserFallbackReady
            ? "narration falls back to your browser voice."
            : "no voice is available because browser fallback is disabled."
        }`
      : browserFallbackReady
        ? "AI voice narration is not configured on this server (add VOICE_TTS_API_KEY or OPENCODE_API_KEY), so Chesslyte falls back to your browser's built-in speech synthesis. Browser voices vary by device and operating system."
        : "AI voice narration is not configured and browser fallback is disabled. Set server voice credentials to enable narration.";

  return (
    <div className="space-y-5">
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Volume2 className="size-4 text-primary" aria-hidden="true" />
            Voice Coach narration
          </CardTitle>
          <CardDescription>
            One shared narrator explains openings, puzzles, middlegame and
            endgame lessons, checkmate practice, and game analysis. Narration is
            off by default and never autoplays while disabled.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4 rounded-xl border border-border/70 px-4 py-3">
            <div className="space-y-0.5">
              <Label htmlFor="voice-enabled">Enable Voice Coach</Label>
              <p
                id="voice-enabled-description"
                className="text-xs leading-relaxed text-muted-foreground"
              >
                Turn narration on or mute it at any time. Muting stops current
                speech immediately and saves the preference to your account.
              </p>
            </div>
            <Switch
              id="voice-enabled"
              checked={settings.enabled}
              onCheckedChange={(checked) => void voice.setEnabled(checked)}
              aria-describedby="voice-enabled-description"
            />
          </div>
          <p
            className={cn(
              "rounded-lg border px-3 py-2 text-xs leading-relaxed",
              statusTone,
            )}
          >
            {statusMessage}
          </p>
          {engineStatus.error ? (
            <p role="alert" className="text-xs text-destructive">
              {engineStatus.error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Coach voice</CardTitle>
          <CardDescription>
            Choose the instructor voice used for AI narration. Browser fallback
            uses the system voice on your device.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {config.voices.length > 0 ? (
            <div
              role="radiogroup"
              aria-label="Coach voice"
              className="grid gap-2 sm:grid-cols-2"
            >
              {config.voices.map((option) => {
                const active = option.id === activeVoiceId;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void voice.setVoiceId(option.id)}
                    className={cn(
                      "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-primary/60 bg-primary/5"
                        : "border-border hover:bg-muted/40",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border",
                      )}
                      aria-hidden="true"
                    >
                      {active ? <Check className="size-3" /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">
                        {option.label}
                      </span>
                      <span className="block text-xs leading-snug text-muted-foreground">
                        {option.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No provider voices are available. Configure a voice on the server
              to enable AI narration; browser fallback will use the system
              voice.
            </p>
          )}

          <div className="space-y-2">
            <Label>Playback speed</Label>
            <div
              role="radiogroup"
              aria-label="Playback speed"
              className="flex flex-wrap gap-1.5"
            >
              {VOICE_SPEED_OPTIONS.map((option) => {
                const active = settings.speed === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void voice.setSpeed(option.value)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background hover:bg-muted/50",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                voice.preview(DEFAULT_VOICE_PREVIEW_TEXT, {
                  voiceId: activeVoiceId ?? undefined,
                  speed: settings.speed,
                })
              }
              disabled={previewing}
            >
              {engineStatus.phase === "loading" ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-3.5" aria-hidden="true" />
              )}
              {engineStatus.phase === "loading"
                ? "Preparing preview…"
                : "Preview voice"}
            </Button>
            {previewing ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => voice.stop()}
              >
                <Square className="size-3.5" aria-hidden="true" />
                Stop preview
              </Button>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Previews work even while narration is off. Chess notation is read
              naturally, e.g. Nf3 becomes “Knight to F3”.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">How narration behaves</CardTitle>
          <CardDescription>
            Context-aware guidance across every learning mode.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2">
          {(Object.keys(NARRATION_CONTEXT_LABELS) as Array<
            keyof typeof NARRATION_CONTEXT_LABELS
          >).map((context) => (
            <div
              key={context}
              className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2"
            >
              <p className="font-medium text-foreground">
                {NARRATION_CONTEXT_LABELS[context]}
              </p>
              <p className="mt-0.5">
                {context === "study"
                  ? "Training steps read the demonstrated move and the idea behind it."
                  : context === "practising"
                    ? "Practice gives guidance without announcing the expected move."
                    : context === "solving"
                      ? "Mastery and puzzles narrate instructions and feedback without giving away the answer."
                      : "Game review explains blunders, missed opportunities and best moves."}
              </p>
            </div>
          ))}
          <p className="sm:col-span-2">
            Next steps interrupt any previous narration, Previous replays that
            step, and mute stops speech immediately. In Mastery mode the voice
            never reads the solution before you solve it.
          </p>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Voice usage</CardTitle>
          <CardDescription>
            AI speech requests are cached and rate limited to keep lessons
            responsive and costs predictable.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Requests today</p>
            <p className="text-xl font-semibold tabular-nums">
              {status.usage.requestsToday}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Failed today</p>
            <p className="text-xl font-semibold tabular-nums">
              {status.usage.failedToday}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Characters today</p>
            <p className="text-xl font-semibold tabular-nums">
              {status.usage.charactersToday}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Cached clips</p>
            <p className="text-xl font-semibold tabular-nums">
              {status.usage.cachedClips}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">All-time requests</p>
            <p className="text-xl font-semibold tabular-nums">
              {status.usage.requestsTotal}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
