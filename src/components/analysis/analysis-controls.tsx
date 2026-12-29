"use client";

import { Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export interface AnalysisSettings {
  depth: number;
  movetimeMs: number;
  multiPV: number;
  skillLevel: number;
}

const DEPTH_OPTIONS = [8, 10, 12, 14, 16, 18, 20, 22];
const TIME_OPTIONS = [500, 800, 1000, 1500, 2000, 3000, 5000];
const MULTIPV_OPTIONS = [1, 2, 3, 4, 5];

function formatTime(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${Number((ms / 1000).toFixed(1))} s`;
}

export interface AnalysisControlsProps {
  settings: AnalysisSettings;
  onSettingsChange: (next: AnalysisSettings) => void;
  autoAnalyze: boolean;
  onAutoAnalyzeChange: (checked: boolean) => void;
  isAnalyzing: boolean;
  onStop: () => void;
  onAnalyzeNow: () => void;
  disabled?: boolean;
  className?: string;
}

export function AnalysisControls({
  settings,
  onSettingsChange,
  autoAnalyze,
  onAutoAnalyzeChange,
  isAnalyzing,
  onStop,
  onAnalyzeNow,
  disabled = false,
  className,
}: AnalysisControlsProps) {
  const update = <K extends keyof AnalysisSettings>(
    key: K,
    value: AnalysisSettings[K],
  ) => {
    onSettingsChange({ ...settings, [key]: value });
  };

  return (
    <Card size="sm" className={cn("shadow-none", className)}>
      <CardHeader>
        <CardTitle>Analysis controls</CardTitle>
        <CardDescription>
          Tune search depth, time cap, lines, and engine strength.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 px-3 py-2">
          <div className="space-y-0.5">
            <Label htmlFor="auto-analyze">Analyze automatically</Label>
            <p className="text-xs text-muted-foreground">
              Re-run whenever the position changes.
            </p>
          </div>
          <Switch
            id="auto-analyze"
            checked={autoAnalyze}
            onCheckedChange={onAutoAnalyzeChange}
            disabled={disabled}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="analysis-depth" className="text-xs">
              Depth
            </Label>
            <Select
              value={String(settings.depth)}
              onValueChange={(value) => update("depth", Number(value))}
              disabled={disabled}
            >
              <SelectTrigger
                id="analysis-depth"
                size="sm"
                className="w-full"
                aria-label="Search depth"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {DEPTH_OPTIONS.map((depth) => (
                  <SelectItem key={depth} value={String(depth)}>
                    {depth} plies
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="analysis-time" className="text-xs">
              Time cap
            </Label>
            <Select
              value={String(settings.movetimeMs)}
              onValueChange={(value) => update("movetimeMs", Number(value))}
              disabled={disabled}
            >
              <SelectTrigger
                id="analysis-time"
                size="sm"
                className="w-full"
                aria-label="Time limit per search"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {TIME_OPTIONS.map((time) => (
                  <SelectItem key={time} value={String(time)}>
                    {formatTime(time)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="analysis-multipv" className="text-xs">
              Lines (MultiPV)
            </Label>
            <Select
              value={String(settings.multiPV)}
              onValueChange={(value) => update("multiPV", Number(value))}
              disabled={disabled}
            >
              <SelectTrigger
                id="analysis-multipv"
                size="sm"
                className="w-full"
                aria-label="Number of analysis lines"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {MULTIPV_OPTIONS.map((lines) => (
                  <SelectItem key={lines} value={String(lines)}>
                    {lines} {lines === 1 ? "line" : "lines"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="analysis-skill" className="text-xs">
                Strength
              </Label>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {settings.skillLevel}/20
              </span>
            </div>
            <input
              id="analysis-skill"
              type="range"
              min={0}
              max={20}
              step={1}
              value={settings.skillLevel}
              onChange={(event) =>
                update("skillLevel", Number(event.target.value))
              }
              disabled={disabled}
              className="mt-1.5 h-2 w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Engine strength (Skill Level 0 to 20)"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAnalyzing ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onStop}
              disabled={disabled}
            >
              <Square className="size-3.5 fill-current" aria-hidden="true" />
              Stop search
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={onAnalyzeNow}
              disabled={disabled}
            >
              <Play className="size-3.5" aria-hidden="true" />
              Analyze now
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            Searches stop at the depth or time cap, whichever comes first.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
