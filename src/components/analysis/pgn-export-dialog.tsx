"use client";

import { useState } from "react";
import { Check, Copy, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export interface PGNExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pgn: string;
  onClear?: () => void;
  fileName?: string;
  title?: string;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // try legacy fallback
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

function downloadText(text: string, fileName: string) {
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

export function PGNExportDialog({
  open,
  onOpenChange,
  pgn,
  onClear,
  fileName = "chesslyte-analysis.pgn",
  title = "Export PGN",
}: PGNExportDialogProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(pgn);
    if (!ok) {
      toast.error("Could not copy to the clipboard.");
      return;
    }
    setCopied(true);
    toast.success("PGN copied");
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <SheetHeader className="shrink-0 border-b border-border p-4 pr-12">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            Copy the current line as PGN, download it as a .pgn file, or clear
            the current game.
          </SheetDescription>
        </SheetHeader>
        <div className="scrollbar-thin min-h-0 flex-1 p-4">
          <Textarea
            value={pgn}
            readOnly
            spellCheck={false}
            className="min-h-72 font-mono text-xs"
            aria-label="PGN export"
          />
        </div>
        <SheetFooter className="shrink-0 border-t border-border p-4">
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleCopy()}
              disabled={!pgn}
            >
              {copied ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              Copy PGN
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => downloadText(pgn, fileName)}
              disabled={!pgn}
            >
              <Download className="size-3.5" aria-hidden="true" />
              Export file
            </Button>
            {onClear ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  onClear();
                  onOpenChange(false);
                }}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Clear PGN
              </Button>
            ) : null}
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
