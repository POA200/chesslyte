"use client";

import { useState, useTransition } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useIsMounted } from "@/hooks/use-is-mounted";
import { updateThemePreferenceAction } from "@/server/actions/settings";
import { cn } from "@/lib/utils";

const themeOptions = [
  {
    value: "light",
    label: "Light",
    description: "Bright and airy for daytime study.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Low-glare colours for evening sessions.",
    icon: Moon,
  },
  {
    value: "system",
    label: "System",
    description: "Follow your device appearance.",
    icon: Monitor,
  },
] as const;

export function AppearanceForm({
  initialTheme,
}: {
  initialTheme: "LIGHT" | "DARK" | "SYSTEM";
}) {
  const { theme, setTheme } = useTheme();
  const mounted = useIsMounted();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const initial = initialTheme.toLowerCase();
  const activeValue =
    mounted && (theme === "light" || theme === "dark" || theme === "system")
      ? theme
      : initial;

  function handleThemeChange(value: string) {
    if (value !== "light" && value !== "dark" && value !== "system") return;
    setTheme(value);
    setMessage(null);
    startTransition(async () => {
      const result = await updateThemePreferenceAction(value);
      if (result.status === "error") {
        setMessage({ tone: "error", text: result.message ?? "Could not save theme." });
      } else {
        setMessage({ tone: "success", text: result.message ?? "Theme preference saved." });
      }
    });
  }

  return (
    <div className="space-y-4">
      <RadioGroup
        value={activeValue}
        onValueChange={handleThemeChange}
        aria-label="Color theme"
        className="grid gap-3 sm:grid-cols-3"
      >
        {themeOptions.map((option) => {
          const Icon = option.icon;
          const active = activeValue === option.value;

          return (
            <label
              key={option.value}
              htmlFor={`theme-${option.value}`}
              className={cn(
                "flex cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-ring",
                active
                  ? "border-primary/40 bg-primary/5"
                  : "border-border hover:bg-muted/50",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-lg",
                    active
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <RadioGroupItem
                  id={`theme-${option.value}`}
                  value={option.value}
                  aria-label={option.label}
                />
              </div>
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">{option.label}</span>
                <span className="block text-xs leading-relaxed text-muted-foreground">
                  {option.description}
                </span>
              </span>
            </label>
          );
        })}
      </RadioGroup>
      <p className="text-sm leading-relaxed text-muted-foreground" aria-live="polite">
        {message
          ? message.text
          : isPending
            ? "Saving theme to your account…"
            : "Your theme preference is saved to your account and follows you across devices."}
      </p>
    </div>
  );
}
