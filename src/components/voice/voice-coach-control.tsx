"use client";

import Link from "next/link";
import {
  AlertCircle,
  AudioLines,
  Check,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  VOICE_SPEED_OPTIONS,
  type NarrationContext,
} from "@/modules/voice-coach/types";
import { cn } from "@/lib/utils";
import { useVoiceCoach } from "./voice-coach-provider";

export interface VoiceCoachControlProps {
  /** Current narration cue, used if Play/Replay is pressed before audio starts. */
  narrationText?: string | null;
  context?: NarrationContext;
  className?: string;
}

/**
 * Compact, consistent Voice Coach controls placed near lesson titles and
 * instruction panels: mute/unmute, play/pause, replay, playback speed, and
 * (when the configured provider supports it) coach voice selection.
 */
export function VoiceCoachControl({
  narrationText = null,
  context = "study",
  className,
}: VoiceCoachControlProps) {
  const voice = useVoiceCoach();
  const { settings, config, status } = voice;
  const enabled = settings.enabled;
  const phase = status.phase;
  const loading = phase === "loading";
  const playing = phase === "playing";
  const paused = phase === "paused";
  const hasNarration = Boolean(voice.currentRawText || narrationText);
  const activeVoice = voice.effectiveVoiceId;

  const handlePlayOrPause = () => {
    if (loading) return;
    if (playing) {
      voice.pause();
      return;
    }
    if (paused) {
      voice.resume();
      return;
    }
    if (voice.currentRawText) {
      voice.replay();
    } else if (narrationText) {
      voice.speak(narrationText, { context });
    }
  };

  const handleReplay = () => {
    if (loading) return;
    if (voice.currentRawText) {
      voice.replay();
    } else if (narrationText) {
      voice.speak(narrationText, { context });
    }
  };

  const toggleTitle = enabled
    ? "Mute Voice Coach"
    : "Turn on Voice Coach narration";

  return (
    <div
      role="group"
      aria-label="Voice Coach"
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-border bg-card/90 p-0.5 shadow-sm",
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="size-7 rounded-lg"
        onClick={() => void voice.toggleEnabled()}
        aria-pressed={enabled}
        aria-label={enabled ? "Mute Voice Coach" : "Turn on Voice Coach"}
        title={toggleTitle}
      >
        {enabled ? (
          <Volume2 className="size-3.5" aria-hidden="true" />
        ) : (
          <VolumeX className="size-3.5" aria-hidden="true" />
        )}
      </Button>

      {enabled ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-7 rounded-lg"
            onClick={handlePlayOrPause}
            disabled={loading || (!hasNarration && phase === "idle")}
            aria-label={
              loading
                ? "Preparing narration"
                : playing
                  ? "Pause narration"
                  : paused
                    ? "Resume narration"
                    : "Play narration"
            }
            title={
              loading
                ? "Preparing narration…"
                : playing
                  ? "Pause narration"
                  : paused
                    ? "Resume narration"
                    : "Play narration"
            }
          >
            {loading ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : playing ? (
              <Pause className="size-3.5" aria-hidden="true" />
            ) : (
              <Play className="size-3.5" aria-hidden="true" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-7 rounded-lg"
            onClick={handleReplay}
            disabled={loading || !hasNarration}
            aria-label="Replay narration"
            title="Replay narration"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </Button>
          <select
            aria-label="Voice playback speed"
            title="Voice playback speed"
            value={settings.speed}
            onChange={(event) => {
              void voice.setSpeed(Number(event.target.value));
            }}
            className="h-7 rounded-lg border border-border bg-background px-1 text-[0.65rem] font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {VOICE_SPEED_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {config.voices.length > 1 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-7 rounded-lg"
                  aria-label="Choose coach voice"
                  title="Choose coach voice"
                >
                  <AudioLines className="size-3.5" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>Coach voice</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {config.voices.map((option) => {
                  const active = option.id === activeVoice;
                  return (
                    <DropdownMenuItem
                      key={option.id}
                      onSelect={() => void voice.setVoiceId(option.id)}
                      className="flex items-start gap-2"
                    >
                      <Check
                        className={cn(
                          "mt-0.5 size-3.5 shrink-0",
                          active ? "opacity-100" : "opacity-0",
                        )}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium">
                          {option.label}
                        </span>
                        <span className="block text-[0.65rem] leading-snug text-muted-foreground">
                          {option.description}
                        </span>
                      </span>
                    </DropdownMenuItem>
                  );
                })}
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link
                    href="/settings/voice"
                    className="flex items-center gap-2 text-xs"
                  >
                    <Settings className="size-3.5" aria-hidden="true" />
                    Voice settings
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              asChild
              variant="ghost"
              size="icon-xs"
              className="size-7 rounded-lg"
              title="Voice settings"
            >
              <Link href="/settings/voice" aria-label="Open voice settings">
                <Settings className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          )}
          {status.error ? (
            <span
              className="mr-0.5 inline-flex shrink-0"
              title={status.error}
              aria-label={status.error}
              role="img"
            >
              <AlertCircle
                className="size-3.5 text-destructive"
                aria-hidden="true"
              />
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
