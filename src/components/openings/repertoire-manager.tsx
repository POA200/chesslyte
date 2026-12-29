"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarClock,
  Check,
  Dumbbell,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  addRepertoireItemAction,
  createRepertoireAction,
  deleteRepertoireAction,
  deleteRepertoireItemAction,
} from "@/server/actions/openings";
import { SIDE_LABELS } from "@/modules/openings/types";
import type { RepertoireView } from "@/modules/openings/view-types";
import { masteryLabel } from "@/modules/openings/practice";

interface RepertoireManagerProps {
  repertoires: RepertoireView[];
  openings: { id: string; slug: string; name: string; side: string }[];
}

function isDue(nextReviewAt: string | null | undefined): boolean {
  if (!nextReviewAt) return true;
  return new Date(nextReviewAt).getTime() <= Date.now();
}

function AddLineForm({
  repertoireId,
  openings,
  onDone,
}: {
  repertoireId: string;
  openings: { id: string; slug: string; name: string; side: string }[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [movesInput, setMovesInput] = useState("");
  const [startFen, setStartFen] = useState("");
  const [notes, setNotes] = useState("");
  const [openingId, setOpeningId] = useState<string>("none");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addRepertoireItemAction({
        repertoireId,
        name: name || undefined,
        movesInput,
        startFen: startFen || undefined,
        notes: notes || undefined,
        openingId: openingId === "none" ? undefined : openingId,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Line added to repertoire");
      setName("");
      setMovesInput("");
      setStartFen("");
      setNotes("");
      setOpeningId("none");
      router.refresh();
      onDone();
    });
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-xl border border-border bg-muted/30 p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`line-name-${repertoireId}`}>Line name</Label>
          <Input
            id={`line-name-${repertoireId}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. My main line vs Sicilian"
            maxLength={140}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`line-opening-${repertoireId}`}>
            Linked opening <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Select value={openingId} onValueChange={setOpeningId}>
            <SelectTrigger id={`line-opening-${repertoireId}`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No opening link</SelectItem>
              {openings.map((opening) => (
                <SelectItem key={opening.id} value={opening.id}>
                  {opening.name} ({opening.side === "WHITE" ? "White" : "Black"})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`line-moves-${repertoireId}`}>
          Moves (SAN or PGN)
        </Label>
        <Textarea
          id={`line-moves-${repertoireId}`}
          value={movesInput}
          onChange={(event) => setMovesInput(event.target.value)}
          placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O"
          className="min-h-20 font-mono text-xs"
          required
        />
        <p className="text-xs text-muted-foreground">
          Paste a PGN or a space-separated SAN line. Every move is validated with
          chess.js before it is saved.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`line-fen-${repertoireId}`}>
            Starting FEN <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id={`line-fen-${repertoireId}`}
            value={startFen}
            onChange={(event) => setStartFen(event.target.value)}
            placeholder="Leave blank for the standard start position"
            className="font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`line-notes-${repertoireId}`}>
            Notes <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id={`line-notes-${repertoireId}`}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={2000}
            placeholder="Ideas, plans, move-order reminders…"
          />
        </div>
      </div>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="size-3.5" aria-hidden="true" />
          )}
          Save line
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function RepertoireManager({
  repertoires,
  openings,
}: RepertoireManagerProps) {
  const router = useRouter();
  const [newName, setNewName] = useState("");
  const [newSide, setNewSide] = useState<"WHITE" | "BLACK">("WHITE");
  const [newDescription, setNewDescription] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, startCreate] = useTransition();
  const [addOpenFor, setAddOpenFor] = useState<string | null>(null);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [, startItemTransition] = useTransition();
  const [pendingRepertoireId, setPendingRepertoireId] = useState<string | null>(
    null,
  );

  const handleCreate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    startCreate(async () => {
      const result = await createRepertoireAction({
        name: newName,
        side: newSide,
        description: newDescription,
      });
      if (!result.ok) {
        setCreateError(result.error);
        return;
      }
      toast.success("Repertoire created");
      setNewName("");
      setNewDescription("");
      router.refresh();
    });
  };

  const handleDeleteRepertoire = (id: string, name: string) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete repertoire "${name}" and all its lines?`)) {
      return;
    }
    setPendingRepertoireId(id);
    startItemTransition(async () => {
      const result = await deleteRepertoireAction(id);
      setPendingRepertoireId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Repertoire deleted");
      router.refresh();
    });
  };

  const handleDeleteItem = (id: string) => {
    setPendingItemId(id);
    startItemTransition(async () => {
      const result = await deleteRepertoireItemAction(id);
      setPendingItemId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Line removed");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Create a repertoire</CardTitle>
          <CardDescription>
            Organise your personal opening lines for White or Black. Add lines
            from curated openings, Lichess reference variations, or paste your
            own PGN.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-[1fr_10rem_1.4fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="repertoire-name">Name</Label>
              <Input
                id="repertoire-name"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="White repertoire"
                maxLength={80}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="repertoire-side">Side</Label>
              <Select
                value={newSide}
                onValueChange={(value) => setNewSide(value as "WHITE" | "BLACK")}
              >
                <SelectTrigger id="repertoire-side" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="WHITE">White</SelectItem>
                  <SelectItem value="BLACK">Black</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="repertoire-description">
                Description <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="repertoire-description"
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
                maxLength={300}
                placeholder="What is this repertoire for?"
              />
            </div>
            <Button type="submit" disabled={isCreating}>
              {isCreating ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="size-4" aria-hidden="true" />
              )}
              Create
            </Button>
          </form>
          {createError ? (
            <p className="mt-2 text-sm text-destructive" role="alert">
              {createError}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {repertoires.length === 0 ? (
        <Card className="shadow-none">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <BookOpen className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">No repertoires yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Create your first repertoire above, then add variations from any
              opening page or paste your own PGN lines.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {repertoires.map((repertoire) => (
            <Card key={repertoire.id} className="shadow-none">
              <CardHeader>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-lg">{repertoire.name}</CardTitle>
                      <Badge variant="outline">
                        {SIDE_LABELS[repertoire.side]}
                      </Badge>
                      <Badge variant="secondary">
                        {repertoire.itemCount}{" "}
                        {repertoire.itemCount === 1 ? "line" : "lines"}
                      </Badge>
                    </div>
                    {repertoire.description ? (
                      <CardDescription>{repertoire.description}</CardDescription>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild size="sm" disabled={repertoire.itemCount === 0}>
                      <Link
                        href={`/learn/openings/practice?repertoire=${repertoire.id}`}
                      >
                        <Dumbbell className="size-3.5" aria-hidden="true" />
                        Practice
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setAddOpenFor((current) =>
                          current === repertoire.id ? null : repertoire.id,
                        )
                      }
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Add line
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={pendingRepertoireId === repertoire.id}
                      onClick={() =>
                        handleDeleteRepertoire(repertoire.id, repertoire.name)
                      }
                      aria-label={`Delete repertoire ${repertoire.name}`}
                    >
                      {pendingRepertoireId === repertoire.id ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      )}
                      Delete
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {addOpenFor === repertoire.id ? (
                  <AddLineForm
                    repertoireId={repertoire.id}
                    openings={openings}
                    onDone={() => setAddOpenFor(null)}
                  />
                ) : null}

                {repertoire.items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                    No lines in this repertoire yet. Use “Add line” or save a
                    variation from any opening page.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {repertoire.items.map((item) => {
                      const progress = item.progress;
                      const due = isDue(progress?.nextReviewAt);
                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border border-border p-3"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium">{item.name}</p>
                                {item.openingSlug ? (
                                  <Link
                                    href={`/learn/openings/${item.openingSlug}`}
                                    className="text-xs text-primary underline-offset-4 hover:underline"
                                  >
                                    {item.openingName}
                                  </Link>
                                ) : null}
                                {item.variationName ? (
                                  <Badge variant="outline" className="text-[0.62rem]">
                                    {item.variationName}
                                  </Badge>
                                ) : null}
                              </div>
                              <p className="truncate font-mono text-xs text-muted-foreground">
                                {item.moves}
                              </p>
                              {item.notes ? (
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                  {item.notes}
                                </p>
                              ) : null}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <Badge variant="secondary" className="text-[0.64rem]">
                                  <Check className="size-3" aria-hidden="true" />
                                  Mastery {progress?.mastery ?? 0}/5 ·{" "}
                                  {masteryLabel(progress?.mastery ?? 0)}
                                </Badge>
                                {due ? (
                                  <Badge variant="outline" className="border-highlight/40 bg-highlight-soft text-[0.64rem] text-highlight-foreground dark:text-highlight">
                                    <CalendarClock className="size-3" aria-hidden="true" />
                                    Due for review
                                  </Badge>
                                ) : (
                                  <span className="text-[0.68rem] text-muted-foreground">
                                    Next review{" "}
                                    {progress?.nextReviewAt
                                      ? new Intl.DateTimeFormat("en-US", {
                                          dateStyle: "medium",
                                        }).format(new Date(progress.nextReviewAt))
                                      : "—"}
                                  </span>
                                )}
                                {progress && progress.attempts > 0 ? (
                                  <span className="text-[0.68rem] text-muted-foreground">
                                    {progress.correct}/{progress.attempts} correct
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <Button asChild size="xs" variant="outline">
                                <Link
                                  href={`/learn/openings/practice?repertoire=${repertoire.id}&line=${item.id}`}
                                >
                                  <Dumbbell className="size-3" aria-hidden="true" />
                                  Train
                                </Link>
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                disabled={pendingItemId === item.id}
                                onClick={() => handleDeleteItem(item.id)}
                                aria-label={`Remove ${item.name}`}
                              >
                                {pendingItemId === item.id ? (
                                  <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Trash2 className="size-3" aria-hidden="true" />
                                )}
                                Remove
                              </Button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
