"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  BookOpen,
  History,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { contextSummary, trimContextForTask } from "@/modules/ai-assistant/context";
import { useAiUiContext } from "@/modules/ai-assistant/ui-context";
import {
  AI_EXPLANATION_STYLES,
  AI_STYLE_LABELS,
  type AiConversationMessage,
  type AiConversationSummary,
  type AiExplanationStyle,
  type AiTask,
} from "@/modules/ai-assistant/types";
import {
  askAssistantAction,
  deleteAiConversationAction,
  getAiConversationAction,
  listAiConversationsAction,
} from "@/server/actions/ai";

export interface AssistantChatProps {
  configured: boolean;
  model: string | null;
  initialStyle: AiExplanationStyle;
  initialConversations?: AiConversationSummary[];
  compact?: boolean;
  onClose?: () => void;
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function AssistantChat({
  configured,
  model,
  initialStyle,
  initialConversations,
  compact = false,
  onClose,
}: AssistantChatProps) {
  const uiContext = useAiUiContext();
  const summary = useMemo(() => contextSummary(uiContext), [uiContext]);

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiConversationMessage[]>([]);
  const [conversations, setConversations] = useState<AiConversationSummary[]>(
    initialConversations ?? [],
  );
  const [showHistory, setShowHistory] = useState(!compact);
  const [style, setStyle] = useState<AiExplanationStyle>(initialStyle);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastMeta, setLastMeta] = useState<{
    engineDataUsed: boolean;
    notes: string[];
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const localMessageCounter = useRef(0);

  const refreshConversations = useCallback(async () => {
    const result = await listAiConversationsAction();
    if (result.ok && result.data) setConversations(result.data);
  }, []);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, sending]);

  async function sendMessage(rawText: string, task: AiTask = "chat") {
    const text = rawText.trim();
    if (!text || sending) return;
    if (!configured) {
      setError(
        "The AI assistant is not configured on this server. Chess features continue to work normally.",
      );
      return;
    }
    if (text.length > 2_000) {
      setError("Messages must be 2,000 characters or fewer.");
      return;
    }
    setSending(true);
    setError(null);

    let clientContext =
      task === "training-recommendation"
        ? undefined
        : trimContextForTask(uiContext, task);
    if (
      task === "explain-move" &&
      clientContext &&
      !clientContext.selectedMove &&
      clientContext.moves && clientContext.moves.length > 0
    ) {
      clientContext = {
        ...clientContext,
        selectedMove: clientContext.moves[clientContext.moves.length - 1],
      };
    }

    localMessageCounter.current += 1;
    const optimisticId = `local-${localMessageCounter.current}`;
    const optimisticMessage: AiConversationMessage = {
      id: optimisticId,
      role: "USER",
      content: text,
      createdAt: new Date(0).toISOString(),
    };
    setMessages((current) => [...current, optimisticMessage]);

    try {
      const result = await askAssistantAction({
        ...(conversationId ? { conversationId } : {}),
        task,
        message: text,
        ...(clientContext ? { context: clientContext } : {}),
        style,
      });
      if (!result.ok || !result.data) {
        setMessages((current) =>
          current.filter((message) => message.id !== optimisticId),
        );
        setError(result.ok ? "The assistant returned no response." : result.error);
        return;
      }
      const data = result.data;
      setConversationId(data.conversationId);
      setMessages((current) => [
        ...current.filter((message) => message.id !== optimisticId),
        optimisticMessage,
        data.reply,
      ]);
      setLastMeta({ engineDataUsed: data.engineDataUsed, notes: data.contextNotes });
      setInput("");
      void refreshConversations();
    } catch {
      setMessages((current) =>
        current.filter((message) => message.id !== optimisticId),
      );
      setError("Network error while contacting the assistant. Please try again.");
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void sendMessage(input, "chat");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage(input, "chat");
    }
  }

  function startNewConversation() {
    setConversationId(null);
    setMessages([]);
    setError(null);
    setLastMeta(null);
    setInput("");
  }

  function toggleHistory() {
    const next = !showHistory;
    setShowHistory(next);
    if (next) void refreshConversations();
  }

  async function openConversation(id: string) {
    setLoadingConversation(true);
    setError(null);
    try {
      const result = await getAiConversationAction({ conversationId: id });
      if (!result.ok || !result.data) {
        toast.error(result.ok ? "Conversation not found." : result.error);
        return;
      }
      setConversationId(result.data.id);
      setMessages(result.data.messages);
      setStyle(result.data.explanationStyle);
      setLastMeta(null);
      if (compact) setShowHistory(false);
    } catch {
      toast.error("Could not load that conversation.");
    } finally {
      setLoadingConversation(false);
    }
  }

  async function deleteConversation(id: string) {
    const result = await deleteAiConversationAction({ conversationId: id });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setConversations((current) => current.filter((item) => item.id !== id));
    if (conversationId === id) startNewConversation();
  }

  const hasPosition = Boolean(summary.hasFen || summary.hasPgn || summary.moveCount > 0);
  const quickActions: Array<{
    task: AiTask;
    label: string;
    message: string;
    enabled: boolean;
  }> = [
    {
      task: "explain-position",
      label: "Explain this position",
      message: "Explain this position.",
      enabled: hasPosition,
    },
    {
      task: "explain-move",
      label: "Explain this move",
      message: summary.selectedMove
        ? `Explain this move: ${summary.selectedMove}.`
        : "Explain the last move.",
      enabled: hasPosition,
    },
    {
      task: "explain-variation",
      label: "Explain this variation",
      message: "Explain this variation.",
      enabled: Boolean(summary.hasPgn || summary.moveCount > 1),
    },
    {
      task: "explain-opening",
      label: "Explain this opening",
      message: summary.openingName
        ? `Explain this opening: ${summary.openingName}.`
        : "Explain this opening.",
      enabled: Boolean(summary.openingName || summary.moveCount > 1),
    },
    {
      task: "explain-tactic",
      label: "Explain this tactic",
      message: "Explain this tactic.",
      enabled: Boolean(hasPosition || summary.puzzleObjective),
    },
    {
      task: "explain-endgame",
      label: "Explain this endgame",
      message: "Explain this endgame.",
      enabled: summary.hasFen,
    },
    {
      task: "training-recommendation",
      label: "Training recommendation",
      message: "What should I work on today?",
      enabled: true,
    },
  ];

  const contextBadges = (
    <>
      {summary.hasFen ? <Badge variant="outline">Position</Badge> : null}
      {summary.selectedMove ? (
        <Badge variant="outline">Move {summary.selectedMove}</Badge>
      ) : null}
      {summary.openingName ? (
        <Badge variant="outline">Opening</Badge>
      ) : null}
      {summary.lessonTitle ? (
        <Badge variant="outline">Lesson</Badge>
      ) : null}
      {summary.puzzleObjective ? (
        <Badge variant="outline">Puzzle</Badge>
      ) : null}
      {summary.hasEngine ? (
        <Badge variant="default">Stockfish data</Badge>
      ) : (
        <Badge variant="secondary">No engine data</Badge>
      )}
    </>
  );

  const conversationList = (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Conversations
        </p>
        <span className="text-[0.65rem] text-muted-foreground">{conversations.length}</span>
      </div>
      {conversations.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">
          No saved conversations yet.
        </p>
      ) : (
        conversations.map((conversation) => (
          <div
            key={conversation.id}
            className={cn(
              "flex items-center gap-1 rounded-lg border px-2 py-1.5 text-sm transition-colors",
              conversation.id === conversationId
                ? "border-primary/50 bg-primary/5"
                : "border-transparent hover:bg-muted/60",
            )}
          >
            <button
              type="button"
              onClick={() => void openConversation(conversation.id)}
              className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              disabled={loadingConversation}
            >
              <span className="block truncate text-xs font-medium">
                {conversation.title}
              </span>
              <span className="block text-[0.65rem] text-muted-foreground">
                {formatWhen(conversation.updatedAt)} · {conversation.messageCount} messages
              </span>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete conversation ${conversation.title}`}
              onClick={() => void deleteConversation(conversation.id)}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        ))
      )}
    </div>
  );

  return (
    <div
      className={cn(
        "flex min-h-0 flex-col",
        compact
          ? "h-full bg-card"
          : "h-[min(44rem,calc(100dvh-11rem))] min-h-[28rem] rounded-xl border border-border bg-card p-4",
      )}
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Chesslyte Assistant</p>
            <p className="truncate text-[0.68rem] text-muted-foreground">
              {configured
                ? `${model ?? "OpenCode"} · ${AI_STYLE_LABELS[style]}`
                : "Not configured on this server"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <label className="sr-only" htmlFor="assistant-style">
            Explanation style
          </label>
          <select
            id="assistant-style"
            value={style}
            onChange={(event) => setStyle(event.target.value as AiExplanationStyle)}
            className="h-8 rounded-lg border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {AI_EXPLANATION_STYLES.map((option) => (
              <option key={option} value={option}>
                {AI_STYLE_LABELS[option]}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="New conversation"
            title="New conversation"
            onClick={startNewConversation}
          >
            <MessageSquarePlus className="size-4" aria-hidden="true" />
          </Button>
          {compact ? (
            <Button
              type="button"
              variant={showHistory ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label="Conversation history"
              title="Conversation history"
              onClick={toggleHistory}
            >
              <History className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          {compact && onClose ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close assistant"
              onClick={onClose}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </header>

      {compact && showHistory ? (
        <div className="max-h-44 shrink-0 overflow-y-auto border-b border-border py-2">
          {conversationList}
        </div>
      ) : null}

      <div
        className={cn(
          "min-h-0 flex-1",
          compact
            ? "flex flex-col overflow-hidden"
            : "grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]",
        )}
      >
        {!compact ? (
          <aside className="scrollbar-thin min-h-0 overflow-y-auto border-b border-border pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-3">
            {conversationList}
          </aside>
        ) : null}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="shrink-0 space-y-2 border-b border-border pb-3">
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
                  Current context
                </span>
                {contextBadges}
              </div>
              {summary.lessonTitle ? (
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  Lesson: {summary.lessonTitle}
                </p>
              ) : null}
              {summary.puzzleObjective ? (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  Puzzle: {summary.puzzleObjective}
                </p>
              ) : null}
              {!hasPosition && !summary.lessonTitle && !summary.puzzleObjective ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Open a lesson, puzzle or analysis board for contextual explanations.
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickActions.map((action) => (
                <Button
                  key={action.task}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={!configured || sending || !action.enabled}
                  onClick={() => void sendMessage(action.message, action.task)}
                >
                  {action.label}
                </Button>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                asChild
              >
                <Link href="/assistant/review">Review my game</Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                asChild
              >
                <Link href="/coach">
                  <BookOpen className="size-3.5" aria-hidden="true" />
                  Coach page
                </Link>
              </Button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto py-3"
            aria-live="polite"
          >
            {loadingConversation ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Loading conversation…
              </p>
            ) : messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">Ask about your chess.</p>
                <p className="mt-1 leading-relaxed">
                  Use the quick actions above to explain the current position, move,
                  opening, tactic or endgame. The assistant only receives the context
                  relevant to your request, and engine evaluations are attached only
                  when genuine Stockfish data is available.
                </p>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    "flex",
                    message.role === "USER" ? "justify-end" : "justify-start",
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[92%] rounded-xl px-3 py-2 text-sm leading-relaxed",
                      message.role === "USER"
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-background",
                    )}
                  >
                    <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  </div>
                </div>
              ))
            )}
            {sending ? (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Thinking…
                </div>
              </div>
            ) : null}
            {lastMeta && !sending ? (
              <p className="text-[0.65rem] leading-relaxed text-muted-foreground">
                {lastMeta.engineDataUsed
                  ? "Grounded with verified Stockfish engine data. "
                  : ""}
                {lastMeta.notes.length > 0 ? lastMeta.notes.join(" ") : ""}
              </p>
            ) : null}
          </div>

          {!configured ? (
            <div className="shrink-0 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              The AI assistant is not configured on this server. Set the server-side
              OpenCode credentials to enable it. Every chess feature works normally.{" "}
              <Link href="/settings/ai" className="underline">
                AI settings
              </Link>
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="mt-2 shrink-0 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="flex shrink-0 items-end gap-2 border-t border-border pt-3">
            <label htmlFor="assistant-input" className="sr-only">
              Message the chess assistant
            </label>
            <textarea
              id="assistant-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              maxLength={2_000}
              disabled={!configured || sending}
              placeholder={
                configured
                  ? "Ask a chess question… (Enter to send, Shift+Enter for a new line)"
                  : "AI assistant is unavailable until configured"
              }
              className="min-h-9 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!configured || sending || !input.trim()}
              aria-label="Send message"
            >
              {sending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-4" aria-hidden="true" />
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
