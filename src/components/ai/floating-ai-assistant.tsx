"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssistantChat } from "@/components/ai/assistant-chat";
import type { AiSettingsData } from "@/modules/ai-assistant/types";

const HIDDEN_PREFIXES = [
  "/assistant",
  "/settings",
  "/coach",
  "/play/friend/game",
  "/play/friend/join",
];

export function FloatingAiAssistant({
  configured,
  model,
  settings,
}: {
  configured: boolean;
  model: string | null;
  settings: AiSettingsData;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  if (!settings.enabled || !settings.showFloatingAssistant) return null;
  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;

  return (
    <>
      {open ? (
        <div
          className="fixed bottom-20 right-4 z-50 flex h-[min(38rem,calc(100dvh-6rem))] w-[min(25rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          role="dialog"
          aria-label="Chesslyte AI assistant"
        >
          <AssistantChat
            compact
            configured={configured}
            model={model}
            initialStyle={settings.explanationStyle}
            onClose={() => setOpen(false)}
          />
        </div>
      ) : null}
      <Button
        type="button"
        size="icon"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? "Close Chesslyte AI assistant" : "Open Chesslyte AI assistant"}
        aria-expanded={open}
        className="fixed bottom-4 right-4 z-50 size-12 rounded-full shadow-lg"
      >
        {open ? (
          <X className="size-5" aria-hidden="true" />
        ) : (
          <Sparkles className="size-5" aria-hidden="true" />
        )}
      </Button>
    </>
  );
}
