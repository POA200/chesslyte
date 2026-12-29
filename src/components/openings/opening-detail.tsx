"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Dumbbell,
  ExternalLink,
  Loader2,
  Star,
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
import {
  setOpeningCompletedAction,
  setOpeningFavoriteAction,
} from "@/server/actions/openings";
import { splitSanLine } from "@/modules/openings/content-parse";
import {
  DIFFICULTY_LABELS,
  SIDE_LABELS,
  STYLE_LABELS,
} from "@/modules/openings/types";
import type {
  OpeningDetailView,
  OpeningVariationView,
} from "@/modules/openings/view-types";
import { OpeningBoardExplorer } from "./opening-board-explorer";
import type { RepertoireOption } from "./save-line-to-repertoire";

interface OpeningDetailProps {
  opening: OpeningDetailView;
  repertoires: RepertoireOption[];
}

function formatMoveLabel(ply: number, san: string): string {
  const moveNumber = Math.ceil(ply / 2);
  return ply % 2 === 1 ? `${moveNumber}. ${san}` : `${moveNumber}... ${san}`;
}

function MainLineMoves({ moves }: { moves: string }) {
  const sans = splitSanLine(moves);
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-sm">
      {sans.map((san, index) => (
        <span
          key={`${index}-${san}`}
          className={
            index % 2 === 0
              ? "text-foreground"
              : "text-muted-foreground"
          }
        >
          {index % 2 === 0 ? `${Math.floor(index / 2) + 1}.` : ""}
          {san}
        </span>
      ))}
    </div>
  );
}

function BulletCard({
  title,
  description,
  items,
  icon: Icon,
}: {
  title: string;
  description?: string;
  items: string[];
  icon?: React.ComponentType<{ className?: string }>;
}) {
  if (items.length === 0) return null;
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {Icon ? <Icon className="size-4 text-primary" aria-hidden="true" /> : null}
          {title}
        </CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed">
              <span
                className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/60"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function MainLineExplanations({
  variation,
}: {
  variation: OpeningVariationView;
}) {
  const moves = splitSanLine(variation.moves);
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-base">Main line — move by move</CardTitle>
        <CardDescription>{variation.name}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <MainLineMoves moves={variation.moves} />
        <ol className="space-y-3 border-t border-border pt-4">
          {variation.annotations.map((annotation) => (
            <li key={annotation.ply} className="flex gap-3 text-sm leading-relaxed">
              <span className="w-16 shrink-0 font-mono text-xs font-medium text-muted-foreground">
                {formatMoveLabel(annotation.ply, annotation.san)}
              </span>
              <span>{annotation.text}</span>
            </li>
          ))}
        </ol>
        {variation.description ? (
          <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
            {variation.description}
          </p>
        ) : null}
        {moves.length === 0 ? (
          <p className="text-sm text-muted-foreground">No moves recorded.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function OpeningDetail({ opening, repertoires }: OpeningDetailProps) {
  const [favorite, setFavorite] = useState(opening.favorite);
  const [completed, setCompleted] = useState(opening.completed);
  const [isFavoritePending, startFavorite] = useTransition();
  const [isCompletedPending, startCompleted] = useTransition();

  const mainLineVariation: OpeningVariationView | null =
    opening.curatedVariations.find((variation) => variation.isMainLine) ??
    opening.curatedVariations[0] ??
    null;

  const toggleFavorite = () => {
    const next = !favorite;
    setFavorite(next);
    startFavorite(async () => {
      const result = await setOpeningFavoriteAction({
        openingId: opening.id,
        favorite: next,
      });
      if (!result.ok) {
        setFavorite(!next);
        toast.error(result.error);
        return;
      }
      toast.success(next ? "Saved to favorites" : "Removed from favorites");
    });
  };

  const toggleCompleted = () => {
    const next = !completed;
    setCompleted(next);
    startCompleted(async () => {
      const result = await setOpeningCompletedAction({
        openingId: opening.id,
        completed: next,
      });
      if (!result.ok) {
        setCompleted(!next);
        toast.error(result.error);
        return;
      }
      toast.success(next ? "Marked as complete" : "Marked as not complete");
    });
  };

  return (
    <div className="space-y-6">
      <Link
        href="/learn/openings"
        className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to opening library
      </Link>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {opening.ecoCode ? (
                <Badge variant="secondary" className="font-mono">
                  {opening.ecoCode}
                </Badge>
              ) : null}
              <Badge variant="outline">{opening.family}</Badge>
              <Badge variant="outline">{SIDE_LABELS[opening.side]}</Badge>
              {opening.isCurated ? (
                <Badge className="bg-primary/10 text-primary hover:bg-primary/15">
                  <BookOpen className="size-3" aria-hidden="true" />
                  Curated guide
                </Badge>
              ) : (
                <Badge variant="outline">Reference family</Badge>
              )}
              {favorite ? (
                <Badge variant="outline" className="border-highlight/40 bg-highlight-soft text-highlight-foreground dark:text-highlight">
                  <Star className="size-3 fill-current" aria-hidden="true" />
                  Favorite
                </Badge>
              ) : null}
              {completed ? (
                <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">
                  <Check className="size-3" aria-hidden="true" />
                  Completed
                </Badge>
              ) : null}
            </div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              {opening.name}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground text-pretty">
              {opening.description}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {opening.difficulty ? (
                <Badge variant="outline">{DIFFICULTY_LABELS[opening.difficulty]}</Badge>
              ) : null}
              {opening.style ? (
                <Badge variant="outline">{STYLE_LABELS[opening.style]}</Badge>
              ) : null}
              {opening.popularity !== null ? (
                <Badge variant="outline">Popularity {opening.popularity}/100</Badge>
              ) : null}
              {opening.recommendedSkill ? (
                <Badge variant="outline">Recommended: {opening.recommendedSkill}</Badge>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={favorite ? "secondary" : "outline"}
              size="sm"
              onClick={toggleFavorite}
              disabled={isFavoritePending}
              aria-pressed={favorite}
            >
              {isFavoritePending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Star
                  className={favorite ? "size-4 fill-current" : "size-4"}
                  aria-hidden="true"
                />
              )}
              {favorite ? "Favorited" : "Save favorite"}
            </Button>
            <Button
              type="button"
              variant={completed ? "secondary" : "outline"}
              size="sm"
              onClick={toggleCompleted}
              disabled={isCompletedPending}
              aria-pressed={completed}
            >
              {isCompletedPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : completed ? (
                <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
              ) : (
                <Circle className="size-4" aria-hidden="true" />
              )}
              {completed ? "Completed" : "Mark complete"}
            </Button>
            {opening.isCurated ? (
              <Button asChild size="sm">
                <Link
                  href={`/learn/openings/practice?opening=${opening.slug}&side=${opening.side}`}
                >
                  <Dumbbell className="size-4" aria-hidden="true" />
                  Practice
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      <OpeningBoardExplorer
        openingId={opening.id}
        openingName={opening.name}
        openingSlug={opening.slug}
        openingSide={opening.side}
        mainLineMoves={opening.mainLineMoves}
        curatedVariations={opening.curatedVariations}
        referenceVariations={opening.referenceVariations}
        repertoires={repertoires}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {opening.history ? (
          <Card className="shadow-none lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Historical context</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
              <p>{opening.history}</p>
              {opening.mainLineMoves ? (
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Main line
                  </p>
                  <MainLineMoves moves={opening.mainLineMoves} />
                </div>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {mainLineVariation ? (
          <MainLineExplanations variation={mainLineVariation} />
        ) : opening.mainLineMoves ? (
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">Main line</CardTitle>
              <CardDescription>
                {opening.name} — representative Lichess reference line
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <MainLineMoves moves={opening.mainLineMoves} />
              <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                Select any variation in the explorer above to see every move on
                the board with position labels from the Lichess opening
                database.
              </p>
            </CardContent>
          </Card>
        ) : null}

        <BulletCard
          title="Strategic plans"
          items={opening.strategicPlans}
        />
        <BulletCard
          title="Typical pawn structures"
          items={opening.pawnStructures}
        />
        <BulletCard
          title="Tactical motifs"
          items={opening.tacticalMotifs}
        />
        <div className="grid gap-5">
          <BulletCard title="Strengths" items={opening.strengths} />
          <BulletCard title="Weaknesses" items={opening.weaknesses} />
        </div>
        <BulletCard
          title="Common mistakes"
          items={opening.commonMistakes}
        />

        {!opening.isCurated ? (
          <Card className="shadow-none lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">About this reference family</CardTitle>
              <CardDescription>
                Imported from the Lichess opening database (CC0).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
              <p>
                {opening.name} is part of Chesslyte&apos;s searchable opening
                encyclopedia. Every variation above is a verified legal line
                with its ECO code, main move order, and position labels derived
                from the maintained Lichess dataset. Curated Chesslyte guides
                with move-by-move annotations cover 23 core opening families;
                use the variation explorer above to study this family&apos;s
                lines move by move, or save any line to your personal
                repertoire for spaced-repetition practice.
              </p>
            </CardContent>
          </Card>
        ) : null}

        <Card className="shadow-none lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Source & attribution</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            {opening.sourceName ? (
              <p>
                Source:{" "}
                {opening.sourceUrl ? (
                  <a
                    href={opening.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                  >
                    {opening.sourceName}
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  opening.sourceName
                )}
              </p>
            ) : null}
            {opening.sourceLicense ? <p>License: {opening.sourceLicense}</p> : null}
            {opening.sourceNotes ? <p>{opening.sourceNotes}</p> : null}
            {opening.sourceRetrievedAt ? (
              <p>
                Retrieved:{" "}
                {new Intl.DateTimeFormat("en-US", {
                  dateStyle: "medium",
                }).format(new Date(opening.sourceRetrievedAt))}
              </p>
            ) : null}
            <p>
              Reference data:{" "}
              <a
                href="https://github.com/lichess-org/chess-openings"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
              >
                lichess-org/chess-openings (CC0)
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
