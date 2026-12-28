"use client";

import { useActionState } from "react";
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
import { updatePreferencesAction } from "@/server/actions/settings";
import type { PreferenceSettings } from "@/server/db/queries/settings";
import { fieldError, initialFormState } from "@/types";

const boardThemes = [
  { value: "FOREST", label: "Forest", description: "Soft green and cream" },
  { value: "SLATE", label: "Slate", description: "Cool grey and white" },
  { value: "WALNUT", label: "Walnut", description: "Warm wood tones" },
  { value: "OCEAN", label: "Ocean", description: "Muted blue and sand" },
] as const;

const pieceSets = [
  { value: "CLASSIC", label: "Classic" },
  { value: "MODERN", label: "Modern" },
  { value: "WOOD", label: "Wood" },
] as const;

const switchSettings = [
  {
    name: "soundEnabled",
    label: "Sound effects",
    description: "Play subtle audio cues for moves and feedback.",
  },
  {
    name: "showCoordinates",
    label: "Board coordinates",
    description: "Show files and ranks around the board.",
  },
  {
    name: "animationsEnabled",
    label: "Piece animations",
    description: "Animate piece movement on the board.",
  },
] as const;

export function PreferencesForm({
  initialPreferences,
}: {
  initialPreferences: PreferenceSettings;
}) {
  const [state, formAction] = useActionState(
    updatePreferencesAction,
    initialFormState,
  );
  const boardThemeError = fieldError(state, "boardTheme");
  const pieceSetError = fieldError(state, "pieceSet");
  const goalError = fieldError(state, "dailyGoalMinutes");

  return (
    <form action={formAction} className="space-y-7">
      <FormMessage
        tone={state.status === "success" ? "success" : "error"}
        message={state.message}
      />

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">Board &amp; pieces</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="boardTheme" label="Board theme" error={boardThemeError}>
            <Select
              name="boardTheme"
              defaultValue={initialPreferences.boardTheme}
            >
              <SelectTrigger
                id="boardTheme"
                className="h-10 w-full"
                aria-invalid={boardThemeError ? true : undefined}
              >
                <SelectValue placeholder="Choose a board theme" />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                {boardThemes.map((theme) => (
                  <SelectItem key={theme.value} value={theme.value}>
                    <span className="flex flex-col items-start gap-0.5">
                      <span>{theme.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {theme.description}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field id="pieceSet" label="Piece set" error={pieceSetError}>
            <Select
              name="pieceSet"
              defaultValue={initialPreferences.pieceSet}
            >
              <SelectTrigger
                id="pieceSet"
                className="h-10 w-full"
                aria-invalid={pieceSetError ? true : undefined}
              >
                <SelectValue placeholder="Choose a piece set" />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                {pieceSets.map((set) => (
                  <SelectItem key={set.value} value={set.value}>
                    {set.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">
          These choices will be applied to boards as they arrive in upcoming
          modules.
        </p>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">Study goal</legend>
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
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Display &amp; sound</legend>
        {switchSettings.map((setting) => (
          <div
            key={setting.name}
            className="flex items-start justify-between gap-4 rounded-xl border border-border/70 px-4 py-3"
          >
            <div className="space-y-0.5">
              <Label htmlFor={setting.name}>{setting.label}</Label>
              <p id={`${setting.name}-description`} className="text-xs leading-relaxed text-muted-foreground">
                {setting.description}
              </p>
            </div>
            <Switch
              id={setting.name}
              name={setting.name}
              value="true"
              defaultChecked={initialPreferences[setting.name]}
              aria-describedby={`${setting.name}-description`}
            />
          </div>
        ))}
      </fieldset>

      <SubmitButton className="h-10 px-4" pendingLabel="Saving…">
        Save preferences
      </SubmitButton>
    </form>
  );
}
