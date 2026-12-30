"use client";

import { useMemo, useRef, useState } from "react";
import { ClipboardPaste, FileUp, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { describePgnGame, validatePgn } from "@/modules/analysis/pgn";
import type { LoadResult } from "@/components/chess/position-io";

export interface PGNImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Validates, loads, and starts analysis for the imported PGN. */
  onImport: (pgn: string) => LoadResult | { ok: boolean; error?: string };
  initialPgn?: string;
}

export function PGNImportDialog({
  open,
  onOpenChange,
  onImport,
  initialPgn = "",
}: PGNImportDialogProps) {
  const [text, setText] = useState(initialPgn);
  const [error, setError] = useState<string | null>(null);
  const [clipboardNote, setClipboardNote] = useState<string | null>(null);
  const [readingClipboard, setReadingClipboard] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const validation = useMemo(
    () => (text.trim() ? validatePgn(text) : null),
    [text],
  );

  const reset = () => {
    setError(null);
    setClipboardNote(null);
  };

  const handlePaste = async () => {
    reset();
    setReadingClipboard(true);
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.clipboard?.readText
      ) {
        throw new Error("Clipboard reading is unavailable.");
      }
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        setClipboardNote(
          "Clipboard is empty. Paste your PGN manually into the text area below.",
        );
        textareaRef.current?.focus();
        return;
      }
      setText(clip);
      const result = validatePgn(clip);
      if (!result.ok) setError(result.error ?? "Invalid PGN.");
    } catch {
      setClipboardNote(
        "Clipboard access was unavailable or denied. Paste your PGN into the text area below.",
      );
      textareaRef.current?.focus();
    } finally {
      setReadingClipboard(false);
    }
  };

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    reset();
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 500_000) {
      setError("That PGN file is too large to import.");
      return;
    }
    void file
      .text()
      .then((content) => {
        setText(content);
        const result = validatePgn(content);
        if (!result.ok) setError(result.error ?? "Invalid PGN.");
      })
      .catch(() => setError("Could not read that PGN file."));
  };

  const handleImport = () => {
    reset();
    const result = validatePgn(text);
    if (!result.ok) {
      setError(result.error ?? "Invalid PGN.");
      textareaRef.current?.focus();
      return;
    }
    try {
      const load = onImport(text);
      if (load && "ok" in load && !load.ok) {
        setError(load.error ?? "Could not import that PGN.");
        return;
      }
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : "Could not import that PGN.",
      );
      return;
    }
    setText("");
    onOpenChange(false);
  };

  const validGame =
    validation && validation.ok && !error ? validation.game : null;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        else reset();
        onOpenChange(next);
      }}
    >
      <SheetContent
        side="right"
        className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <SheetHeader className="shrink-0 border-b border-border p-4 pr-12">
          <SheetTitle>Import PGN</SheetTitle>
          <SheetDescription>
            Paste a game, read it from the clipboard, or import a .pgn file.
            Valid games are loaded instantly and analysed automatically with
            Stockfish.
          </SheetDescription>
        </SheetHeader>

        <div className="scrollbar-thin min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handlePaste()}
              disabled={readingClipboard}
            >
              {readingClipboard ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ClipboardPaste className="size-3.5" aria-hidden="true" />
              )}
              Paste PGN
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp className="size-3.5" aria-hidden="true" />
              Import PGN file
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pgn,application/x-chess-pgn,text/plain"
              className="hidden"
              onChange={handleFile}
            />
            {text ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setText("");
                  reset();
                }}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Clear
              </Button>
            ) : null}
          </div>

          {clipboardNote ? (
            <p
              role="status"
              className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
            >
              {clipboardNote}
            </p>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="pgn-import-text">PGN</Label>
            <Textarea
              ref={textareaRef}
              id="pgn-import-text"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setError(null);
              }}
              spellCheck={false}
              placeholder="[Event &quot;...&quot;]&#10;1. e4 e5 2. Nf3 Nc6 3. Bb5 ..."
              className="min-h-56 font-mono text-xs"
              aria-invalid={error || (validation && !validation.ok) ? true : undefined}
              aria-describedby="pgn-import-status"
            />
          </div>

          <div id="pgn-import-status" aria-live="polite">
            {error ? (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            ) : validGame ? (
              <div className="space-y-1 rounded-lg border border-success/30 bg-success-soft/40 px-3 py-2 text-xs">
                <p className="font-medium text-foreground">
                  Valid PGN · {describePgnGame(validGame)}
                </p>
                <p className="line-clamp-2 break-words font-mono text-[0.68rem] text-muted-foreground">
                  {validGame.sans.slice(0, 24).join(" ")}
                  {validGame.sans.length > 24 ? " …" : ""}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Malformed or illegal PGN moves are rejected before import.
              </p>
            )}
          </div>
        </div>

        <SheetFooter className="shrink-0 border-t border-border p-4">
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleImport}
              disabled={!validGame}
            >
              <FileUp className="size-3.5" aria-hidden="true" />
              Import &amp; analyse
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
