"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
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
  AI_EXPLANATION_STYLES,
  AI_STYLE_LABELS,
  type AiExplanationStyle,
  type AiStatusData,
  type AiUsageSummary,
} from "@/modules/ai-assistant/types";
import { updateAiSettingsAction } from "@/server/actions/ai";

export function AiSettingsForm({
  status,
  usage,
}: {
  status: AiStatusData;
  usage: AiUsageSummary;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(status.settings.enabled);
  const [explanationStyle, setExplanationStyle] = useState<AiExplanationStyle>(
    status.settings.explanationStyle,
  );
  const [showFloatingAssistant, setShowFloatingAssistant] = useState(
    status.settings.showFloatingAssistant,
  );
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    const result = await updateAiSettingsAction({
      enabled,
      explanationStyle,
      showFloatingAssistant,
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("AI settings saved.");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Provider status</CardTitle>
          <CardDescription>
            Credentials stay on the server and are never sent to the browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">Provider</span>
            <span className="font-medium">OpenCode Console API</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">Model</span>
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
              {status.configured ? status.model : "not configured"}
            </code>
          </div>
          <p
            className={
              status.configured
                ? "rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200"
                : "rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-100"
            }
          >
            {status.configured
              ? "AI requests are configured on the server. Chat, game review and coach explanations can call the provider."
              : "AI is off by default. To enable AI requests, set AI_ASSISTANT_ENABLED=\"true\" and provide OPENCODE_API_KEY on the server, then turn on AI assistance for your account below. The assistant and game review explain this while every chess feature continues to work."}
          </p>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Assistant preferences</CardTitle>
          <CardDescription>
            AI features are off by default. Turn them on here when you want the
            assistant, game review explanations, and floating button. Chess
            lessons, puzzles, analysis and multiplayer are unaffected either way.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            <span>
              <span className="font-medium">Enable AI assistance</span>
              <span className="block text-xs text-muted-foreground">
                When off, the floating assistant is hidden and AI requests are rejected.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={showFloatingAssistant}
              onChange={(event) => setShowFloatingAssistant(event.target.checked)}
            />
            <span>
              <span className="font-medium">Show floating assistant button</span>
              <span className="block text-xs text-muted-foreground">
                The assistant stays unobtrusive in the bottom corner of learning screens.
              </span>
            </span>
          </label>
          <div className="space-y-2">
            <Label htmlFor="ai-explanation-style">Default explanation style</Label>
            <select
              id="ai-explanation-style"
              value={explanationStyle}
              onChange={(event) =>
                setExplanationStyle(event.target.value as AiExplanationStyle)
              }
              className="h-9 w-full max-w-xs rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {AI_EXPLANATION_STYLES.map((style) => (
                <option key={style} value={style}>
                  {AI_STYLE_LABELS[style]}
                </option>
              ))}
            </select>
          </div>
          <Button type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            Save AI settings
          </Button>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Usage</CardTitle>
          <CardDescription>Token and request tracking for your account.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Requests today</p>
            <p className="text-xl font-semibold tabular-nums">{usage.requestsToday}</p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Failed today</p>
            <p className="text-xl font-semibold tabular-nums">{usage.failedToday}</p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Tokens today</p>
            <p className="text-xl font-semibold tabular-nums">
              {usage.inputTokensToday + usage.outputTokensToday}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">All-time requests</p>
            <p className="text-xl font-semibold tabular-nums">{usage.requestsTotal}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
