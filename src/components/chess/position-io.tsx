"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy, Download, FileCode2, Upload } from "lucide-react";
import { toast } from "sonner";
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
  SheetTrigger,
} from "@/components/ui/sheet";

export type LoadResult = { ok: true } | { ok: false; error: string } | void;

export interface PositionIoProps {
  fen: string;
  pgn: string;
  onLoadFen: (fen: string) => LoadResult;
  onLoadPgn: (pgn: string) => LoadResult;
  triggerLabel?: string;
  trigger?: ReactNode;
  downloadFileName?: string;
  className?: string;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy fallback.
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function downloadText(text: string, fileName: string): void {
  const blob = new Blob([text], { type: "application/x-chess-pgn" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function PositionIo({
  fen,
  pgn,
  onLoadFen,
  onLoadPgn,
  triggerLabel = "FEN / PGN",
  trigger,
  downloadFileName = "chesslyte-position.pgn",
  className,
}: PositionIoProps) {
  const [open, setOpen] = useState(false);
  const [fenInput, setFenInput] = useState(fen);
  const [pgnInput, setPgnInput] = useState(pgn);
  const [fenError, setFenError] = useState<string | null>(null);
  const [pgnError, setPgnError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"fen" | "pgn" | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setFenInput(fen);
      setPgnInput(pgn);
      setFenError(null);
      setPgnError(null);
    }
    setOpen(nextOpen);
  };

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async (kind: "fen" | "pgn") => {
    const text = kind === "fen" ? fenInput : pgnInput;
    const ok = await copyText(text);
    if (ok) {
      setCopied(kind);
      toast.success(kind === "fen" ? "FEN copied" : "PGN copied");
    } else {
      toast.error("Could not copy to the clipboard.");
    }
  };

  const handleLoadFen = () => {
    setFenError(null);
    try {
      const result = onLoadFen(fenInput.trim());
      if (result && !result.ok) {
        setFenError(result.error);
        return;
      }
      toast.success("Position loaded from FEN");
      setOpen(false);
    } catch (error) {
      setFenError(
        error instanceof Error ? error.message : "Could not load that FEN.",
      );
    }
  };

  const handleLoadPgn = () => {
    setPgnError(null);
    try {
      const result = onLoadPgn(pgnInput.trim());
      if (result && !result.ok) {
        setPgnError(result.error);
        return;
      }
      toast.success("Game loaded from PGN");
      setOpen(false);
    } catch (error) {
      setPgnError(
        error instanceof Error ? error.message : "Could not load that PGN.",
      );
    }
  };

  const defaultTrigger = (
    <Button type="button" variant="outline" size="sm" className={className}>
      <FileCode2 className="size-3.5" aria-hidden="true" />
      {triggerLabel}
    </Button>
  );

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>{trigger ?? defaultTrigger}</SheetTrigger>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b border-border p-5">
          <SheetTitle>Import / export position</SheetTitle>
          <SheetDescription>
            Load a position from FEN or a game from PGN, or copy the current
            position for use elsewhere.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-6 p-5">
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="position-io-fen">Position (FEN)</Label>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => handleCopy("fen")}
              >
                {copied === "fen" ? (
                  <Check className="size-3" aria-hidden="true" />
                ) : (
                  <Copy className="size-3" aria-hidden="true" />
                )}
                Copy FEN
              </Button>
            </div>
            <Textarea
              id="position-io-fen"
              value={fenInput}
              onChange={(event) => setFenInput(event.target.value)}
              spellCheck={false}
              className="min-h-20 font-mono text-xs"
              aria-invalid={fenError ? true : undefined}
              aria-describedby={fenError ? "position-io-fen-error" : undefined}
            />
            {fenError ? (
              <p
                id="position-io-fen-error"
                className="text-xs text-destructive"
                role="alert"
              >
                {fenError}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={handleLoadFen}>
                <Upload className="size-3.5" aria-hidden="true" />
                Load FEN
              </Button>
            </div>
          </section>

          <section className="space-y-2.5 border-t border-border pt-5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="position-io-pgn">Game (PGN)</Label>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => handleCopy("pgn")}
                >
                  {copied === "pgn" ? (
                    <Check className="size-3" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3" aria-hidden="true" />
                  )}
                  Copy PGN
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => downloadText(pgnInput, downloadFileName)}
                >
                  <Download className="size-3" aria-hidden="true" />
                  Download
                </Button>
              </div>
            </div>
            <Textarea
              id="position-io-pgn"
              value={pgnInput}
              onChange={(event) => setPgnInput(event.target.value)}
              spellCheck={false}
              className="min-h-40 font-mono text-xs"
              aria-invalid={pgnError ? true : undefined}
              aria-describedby={pgnError ? "position-io-pgn-error" : undefined}
            />
            {pgnError ? (
              <p
                id="position-io-pgn-error"
                className="text-xs text-destructive"
                role="alert"
              >
                {pgnError}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={handleLoadPgn}>
                <Upload className="size-3.5" aria-hidden="true" />
                Import PGN
              </Button>
            </div>
          </section>
        </div>

        <SheetFooter className="border-t border-border p-5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(false)}
          >
            Close
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
