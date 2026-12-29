"use client";

import { useState, useTransition } from "react";
import { BookPlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { addRepertoireItemAction } from "@/server/actions/openings";
import type { Color } from "@/generated/prisma/enums";

export interface RepertoireOption {
  id: string;
  name: string;
  side: Color;
  itemCount: number;
}

interface SaveLineToRepertoireProps {
  openingId: string;
  openingName: string;
  openingSide: Color;
  variationId?: string | null;
  lineName: string;
  moves: string;
  startFen: string;
  repertoires: RepertoireOption[];
  onRepertoireCreated?: (repertoire: RepertoireOption) => void;
}

export function SaveLineToRepertoire({
  openingId,
  openingName,
  openingSide,
  variationId,
  lineName,
  moves,
  startFen,
  repertoires,
  onRepertoireCreated,
}: SaveLineToRepertoireProps) {
  const [open, setOpen] = useState(false);
  const [repertoireChoice, setRepertoireChoice] = useState<string>(
    repertoires[0]?.id ?? "new",
  );
  const [newName, setNewName] = useState("");
  const [newSide, setNewSide] = useState<Color>(openingSide);
  const [newDescription, setNewDescription] = useState("");
  const [name, setName] = useState(lineName);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setRepertoireChoice(repertoires[0]?.id ?? "new");
      setName(lineName);
      setNotes("");
      setError(null);
      setNewName("");
      setNewDescription("");
      setNewSide(openingSide);
    }
    setOpen(nextOpen);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!moves.trim()) {
      setError("There is no line on the board to save yet.");
      return;
    }
    startTransition(async () => {
      const creatingNew = repertoireChoice === "new";
      const result = await addRepertoireItemAction({
        ...(creatingNew
          ? {
              newRepertoire: {
                name: newName,
                side: newSide,
                description: newDescription || undefined,
              },
            }
          : { repertoireId: repertoireChoice }),
        name,
        movesInput: moves,
        startFen,
        notes: notes || undefined,
        openingId,
        ...(variationId ? { variationId } : {}),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const saved = result.data;
      if (!saved) {
        setError("Could not save that line. Please try again.");
        return;
      }
      if (creatingNew) {
        onRepertoireCreated?.({
          id: saved.repertoireId,
          name: newName,
          side: newSide,
          itemCount: 1,
        });
        setRepertoireChoice(saved.repertoireId);
      }
      toast.success("Line saved to your repertoire");
      setOpen(false);
    });
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <BookPlus className="size-3.5" aria-hidden="true" />
          Save to repertoire
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b border-border p-5">
          <SheetTitle>Save line to repertoire</SheetTitle>
          <SheetDescription>
            Save this line from {openingName} into a personal repertoire so you
            can train it with spaced repetition.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 p-5">
            <div className="space-y-1.5">
              <Label htmlFor="repertoire-save-target">Repertoire</Label>
              <Select
                value={repertoireChoice}
                onValueChange={setRepertoireChoice}
              >
                <SelectTrigger id="repertoire-save-target" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {repertoires.map((repertoire) => (
                    <SelectItem key={repertoire.id} value={repertoire.id}>
                      {repertoire.name} ({repertoire.side === "WHITE" ? "White" : "Black"},{" "}
                      {repertoire.itemCount} {repertoire.itemCount === 1 ? "line" : "lines"})
                    </SelectItem>
                  ))}
                  <SelectItem value="new">+ New repertoire</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {repertoireChoice === "new" ? (
              <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-3">
                <div className="space-y-1.5">
                  <Label htmlFor="repertoire-new-name">New repertoire name</Label>
                  <Input
                    id="repertoire-new-name"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    maxLength={80}
                    placeholder="e.g. White main repertoire"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="repertoire-new-side">Side</Label>
                  <Select
                    value={newSide}
                    onValueChange={(value) => setNewSide(value as Color)}
                  >
                    <SelectTrigger id="repertoire-new-side" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WHITE">White</SelectItem>
                      <SelectItem value="BLACK">Black</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="repertoire-new-description">
                    Description <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="repertoire-new-description"
                    value={newDescription}
                    onChange={(event) => setNewDescription(event.target.value)}
                    maxLength={300}
                  />
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="repertoire-line-name">Line name</Label>
              <Input
                id="repertoire-line-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={140}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="repertoire-line-notes">
                Notes <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="repertoire-line-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={2000}
                placeholder="Key ideas, move orders, or reminders for this line…"
                className="min-h-24"
              />
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Moves to save</p>
              <p className="mt-1 break-words font-mono">{moves || "No moves yet"}</p>
            </div>
            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <SheetFooter className="border-t border-border p-5">
            <Button type="submit" disabled={isPending || !moves.trim()}>
              {isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              Save line
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
