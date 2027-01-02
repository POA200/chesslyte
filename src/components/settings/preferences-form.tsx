"use client";

import { useActionState, useMemo, useState } from "react";
import { Field, fieldDescribedBy } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import {
  BOARD_THEME_OPTIONS,
  boardThemeNameFromSetting,
  type BoardThemeSetting,
} from "@/components/chess/board-theme";
import {
  PIECE_SET_OPTIONS,
  pieceSetNameFromSetting,
  type PieceSetSetting,
} from "@/components/chess/board-pieces";
import { TIME_CONTROLS } from "@/modules/multiplayer/types";
import { updatePreferencesAction } from "@/server/actions/settings";
import type { PreferenceSettings } from "@/server/db/queries/settings";
import { fieldError, initialFormState } from "@/types";

const PREVIEW_FEN =
  "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";

const TRAINING_CATEGORIES = [
  { value: "tactics", label: "Tactics & puzzles" },
  { value: "openings", label: "Openings" },
  { value: "middlegame", label: "Middlegame" },
  { value: "endgames", label: "Endgames" },
  { value: "checkmate", label: "Checkmate patterns" },
  { value: "styles", label: "Chess styles" },
] as const;

const DIFFICULTIES = [
  { value: "BEGINNER", label: "Beginner" },
  { value: "INTERMEDIATE", label: "Intermediate" },
  { value: "ADVANCED", label: "Advanced" },
] as const;

interface PreferencesFormProps {
  initialPreferences: PreferenceSettings;
  initialAi: {
    enabled: boolean;
    explanationStyle: "BEGINNER" | "ADVANCED";
  };
}

function ToggleRow({
  name,
  label,
  description,
  defaultChecked,
}: {
  name: string;
  label: string;
  description: string;
  defaultChecked: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-border/70 px-4 py-3">
      <div className="space-y-0.5">
        <Label htmlFor={name}>{label}</Label>
        <p id={`${name}-description`} className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <Switch
        id={name}
        name={name}
        value="true"
        defaultChecked={defaultChecked}
        aria-describedby={`${name}-description`}
      />
    </div>
  );
}

export function PreferencesForm({
  initialPreferences,
  initialAi,
}: PreferencesFormProps) {
  const [state, formAction] = useActionState(
    updatePreferencesAction,
    initialFormState,
  );
  const [previewTheme, setPreviewTheme] = useState<BoardThemeSetting>(
    initialPreferences.boardTheme as BoardThemeSetting,
  );
  const [previewPieceSet, setPreviewPieceSet] = useState<PieceSetSetting>(
    initialPreferences.pieceSet as PieceSetSetting,
  );
  const timezones = useMemo(() => {
    try {
      if (typeof Intl !== "undefined" && "supportedValuesOf" in Intl) {
        return Intl.supportedValuesOf("timeZone");
      }
    } catch {
      // Fall through to a short common list.
    }
    return ["UTC", "Europe/London", "Europe/Berlin", "America/New_York", "Asia/Tokyo"];
  }, []);

  const boardThemeError = fieldError(state, "boardTheme");
  const pieceSetError = fieldError(state, "pieceSet");
  const goalError = fieldError(state, "dailyGoalMinutes");

  return (
    <form action={formAction} className="space-y-8">
      <FormMessage
        tone={state.status === "success" ? "success" : "error"}
        message={state.message}
      />

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">Board theme &amp; pieces</legend>
        <div className="rounded-xl border border-border bg-muted/20 p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Live preview
          </p>
          <div className="mx-auto w-full max-w-[280px]">
            <ChessBoardView
              fen={PREVIEW_FEN}
              interactive={false}
              soundEnabled={false}
              showAnimations={false}
              orientation={initialPreferences.boardOrientation === "BLACK" ? "black" : "white"}
              boardTheme={boardThemeNameFromSetting(previewTheme)}
              pieceSet={pieceSetNameFromSetting(previewPieceSet)}
              showCoordinates={initialPreferences.showCoordinates}
              legalMoveIndicators={initialPreferences.legalMoveIndicators}
              highlightLastMove={initialPreferences.highlightLastMove}
              highlightCheck={initialPreferences.highlightCheck}
            />
          </div>
        </div>

        <Field id="boardTheme" label="Board theme" error={boardThemeError}>
          <div
            role="radiogroup"
            aria-label="Board theme"
            aria-invalid={boardThemeError ? true : undefined}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
          >
            {BOARD_THEME_OPTIONS.map((theme) => {
              const preview = boardThemeNameFromSetting(theme.value);
              const colors = getSwatches(preview);
              const active = previewTheme === theme.value;
              return (
                <label
                  key={theme.value}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring ${
                    active ? "border-primary/50 bg-primary/5" : "border-border hover:bg-muted/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="boardTheme"
                    value={theme.value}
                    checked={previewTheme === theme.value}
                    onChange={() => setPreviewTheme(theme.value)}
                    className="sr-only"
                    aria-label={theme.label}
                  />
                  <span
                    className="flex size-8 shrink-0 overflow-hidden rounded-md ring-1 ring-black/10"
                    aria-hidden="true"
                  >
                    <span className="w-1/2" style={{ backgroundColor: colors.light }} />
                    <span className="w-1/2" style={{ backgroundColor: colors.dark }} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium leading-tight">{theme.label}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {theme.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </Field>

        <Field id="pieceSet" label="Piece set" error={pieceSetError}>
          <div
            role="radiogroup"
            aria-label="Piece set"
            aria-invalid={pieceSetError ? true : undefined}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
          >
            {PIECE_SET_OPTIONS.map((set) => {
              const active = previewPieceSet === set.value;
              return (
                <label
                  key={set.value}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring ${
                    active ? "border-primary/50 bg-primary/5" : "border-border hover:bg-muted/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="pieceSet"
                    value={set.value}
                    checked={previewPieceSet === set.value}
                    onChange={() => setPreviewPieceSet(set.value)}
                    className="sr-only"
                    aria-label={set.label}
                  />
                  <span className="text-lg" aria-hidden="true">♞</span>
                  <span className="min-w-0">
                    <span className="block font-medium leading-tight">{set.label}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {set.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </Field>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">Gameplay &amp; board behaviour</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="animationSpeed"
            label="Animation speed"
            hint="Controls how quickly pieces move. Off disables animations."
          >
            <Select name="animationSpeed" defaultValue={initialPreferences.animationSpeed}>
              <SelectTrigger id="animationSpeed" className="h-10 w-full">
                <SelectValue placeholder="Choose animation speed" />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                <SelectItem value="OFF">Off</SelectItem>
                <SelectItem value="FAST">Fast</SelectItem>
                <SelectItem value="NORMAL">Normal</SelectItem>
                <SelectItem value="SLOW">Slow</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field id="boardOrientation" label="Board orientation">
            <Select name="boardOrientation" defaultValue={initialPreferences.boardOrientation}>
              <SelectTrigger id="boardOrientation" className="h-10 w-full">
                <SelectValue placeholder="Choose orientation" />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                <SelectItem value="WHITE">White at bottom</SelectItem>
                <SelectItem value="BLACK">Black at bottom</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field
            id="premoveMode"
            label="Pre-moves in bot games"
            hint="Queue your next move while the bot is thinking. One move queues a single premove; Multimove chains several premoves. Premoves that become illegal are discarded."
          >
            <Select name="premoveMode" defaultValue={initialPreferences.premoveMode}>
              <SelectTrigger id="premoveMode" className="h-10 w-full">
                <SelectValue placeholder="Choose premove mode" />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                <SelectItem value="OFF">Off</SelectItem>
                <SelectItem value="ONE">One move</SelectItem>
                <SelectItem value="MULTI">Multimove</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field id="defaultTimeControl" label="Default multiplayer time control">
            <Select name="defaultTimeControl" defaultValue={initialPreferences.defaultTimeControl}>
              <SelectTrigger id="defaultTimeControl" className="h-10 w-full">
                <SelectValue placeholder="Choose time control" />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                {TIME_CONTROLS.map((option) => (
                  <SelectItem key={option.key} value={option.key}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field
            id="defaultEngineStrength"
            label="Default Stockfish strength"
            hint="Skill level 0–20 used as the default training engine strength."
          >
            <Input
              id="defaultEngineStrength"
              name="defaultEngineStrength"
              type="number"
              min={0}
              max={20}
              step={1}
              required
              defaultValue={initialPreferences.defaultEngineStrength}
              className="h-10 w-full sm:max-w-40"
            />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <ToggleRow
            name="soundEnabled"
            label="Move sounds"
            description="Play a subtle sound when pieces move in interactive boards."
            defaultChecked={initialPreferences.soundEnabled}
          />
          <ToggleRow
            name="showCoordinates"
            label="Board coordinates"
            description="Show files and ranks around boards."
            defaultChecked={initialPreferences.showCoordinates}
          />
          <ToggleRow
            name="legalMoveIndicators"
            label="Legal move indicators"
            description="Show dots and capture rings for legal moves when a piece is selected."
            defaultChecked={initialPreferences.legalMoveIndicators}
          />
          <ToggleRow
            name="highlightLastMove"
            label="Last move highlighting"
            description="Highlight the squares of the most recent move."
            defaultChecked={initialPreferences.highlightLastMove}
          />
          <ToggleRow
            name="highlightCheck"
            label="Check highlighting"
            description="Highlight the king's square when in check."
            defaultChecked={initialPreferences.highlightCheck}
          />
          <ToggleRow
            name="autoQueen"
            label="Auto-queen promotion"
            description="Promote to a queen automatically instead of asking."
            defaultChecked={initialPreferences.autoQueen}
          />
          <ToggleRow
            name="confirmResignation"
            label="Confirm resignation"
            description="Ask for confirmation before resigning a multiplayer game."
            defaultChecked={initialPreferences.confirmResignation}
          />
          <ToggleRow
            name="confirmDrawOffers"
            label="Confirm draw offers"
            description="Ask for confirmation before offering a draw."
            defaultChecked={initialPreferences.confirmDrawOffers}
          />
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">Training defaults</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="dailyGoalMinutes"
            label="Daily goal (minutes)"
            error={goalError}
            hint="Between 5 and 180 minutes. Your dashboard tracks progress against this goal."
          >
            <Input
              id="dailyGoalMinutes"
              name="dailyGoalMinutes"
              type="number"
              inputMode="numeric"
              min={5}
              max={180}
              step={5}
              required
              defaultValue={initialPreferences.dailyGoalMinutes}
              aria-invalid={goalError ? true : undefined}
              aria-describedby={fieldDescribedBy(
                "dailyGoalMinutes",
                goalError,
                "Between 5 and 180 minutes. Your dashboard tracks progress against this goal.",
              )}
              className="h-10 w-full sm:max-w-40"
            />
          </Field>

          <Field id="puzzleDifficulty" label="Default puzzle difficulty">
            <Select name="puzzleDifficulty" defaultValue={initialPreferences.puzzleDifficulty}>
              <SelectTrigger id="puzzleDifficulty" className="h-10 w-full">
                <SelectValue placeholder="Choose difficulty" />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                {DIFFICULTIES.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field
            id="defaultLessonDifficulty"
            label="Default lesson difficulty"
            hint="Used by your personalized coach when choosing lessons to recommend."
          >
            <Select name="defaultLessonDifficulty" defaultValue={initialPreferences.defaultLessonDifficulty}>
              <SelectTrigger id="defaultLessonDifficulty" className="h-10 w-full">
                <SelectValue placeholder="Choose difficulty" />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                {DIFFICULTIES.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field
            id="timezone"
            label="Timezone"
            hint="Used for daily streaks and day boundaries. Use an IANA name such as UTC or Europe/Berlin."
          >
            <Input
              id="timezone"
              name="timezone"
              list="timezone-options"
              required
              defaultValue={initialPreferences.timezone}
              placeholder="UTC"
              className="h-10 w-full"
            />
            <datalist id="timezone-options">
              {timezones.map((zone) => (
                <option key={zone} value={zone} />
              ))}
            </datalist>
          </Field>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Preferred training categories</p>
          <p className="text-xs text-muted-foreground">
            Used to shape recommendations and training prompts.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {TRAINING_CATEGORIES.map((category) => (
              <label
                key={category.value}
                className="flex items-center gap-2 rounded-lg border border-border/70 px-3 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  name="preferredTrainingCategories"
                  value={category.value}
                  defaultChecked={initialPreferences.preferredTrainingCategories.includes(category.value)}
                  className="size-4 accent-primary"
                />
                {category.label}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <input type="hidden" name="animationsEnabled" value="true" />

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">AI assistant</legend>
        <ToggleRow
          name="aiEnabled"
          label="Enable AI assistant"
          description="AI features are off by default. Turn on to allow the assistant and game review explanations; every chess feature keeps working either way."
          defaultChecked={initialAi.enabled}
        />
        <Field id="explanationStyle" label="Preferred explanation level">
          <Select name="explanationStyle" defaultValue={initialAi.explanationStyle}>
            <SelectTrigger id="explanationStyle" className="h-10 w-full sm:max-w-xs">
              <SelectValue placeholder="Choose explanation style" />
            </SelectTrigger>
            <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
              <SelectItem value="BEGINNER">Beginner-friendly</SelectItem>
              <SelectItem value="ADVANCED">Advanced</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </fieldset>

      <SubmitButton className="h-10 px-4" pendingLabel="Saving…">
        Save preferences
      </SubmitButton>
    </form>
  );
}

function getSwatches(name: string): { light: string; dark: string } {
  const swatches: Record<string, { light: string; dark: string }> = {
    forest: { light: "#eeeed2", dark: "#769656" },
    brown: { light: "#f0d9b5", dark: "#b58863" },
    blue: { light: "#dee3e6", dark: "#8ca2ad" },
    purple: { light: "#efe6f5", dark: "#8f6aa8" },
    gray: { light: "#e8e8e8", dark: "#8a8a8a" },
    wood: { light: "#e8cfa6", dark: "#9a6a3f" },
    tournament: { light: "#f4f4ee", dark: "#5b7f63" },
    minimal: { light: "#fafafa", dark: "#d4d4d8" },
  };
  return swatches[name] ?? swatches.forest;
}
