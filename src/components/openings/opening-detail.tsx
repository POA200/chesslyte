"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Dumbbell,
  ExternalLink,
  GraduationCap,
  Loader2,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LearningSessionEngine } from "@/components/learning/learning-session-engine";
import { OpeningBoardExplorer } from "./opening-board-explorer";
import type { RepertoireOption } from "./save-line-to-repertoire";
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
import { buildOpeningVariationSession } from "@/modules/learning/builders";
import { boardSideFromColor } from "@/modules/chess/orientation";

interface OpeningDetailProps {
  opening: OpeningDetailView;
  repertoires: RepertoireOption[];
}

function BulletList({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2 text-xs leading-relaxed">
          <span
            className="mt-[0.42rem] size-1.5 shrink-0 rounded-full bg-primary/60"
            aria-hidden="true"
          />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function OpeningDetail({ opening, repertoires }: OpeningDetailProps) {
  const [favorite, setFavorite] = useState(opening.favorite);
  const [completed, setCompleted] = useState(opening.completed);
  const [isFavoritePending, startFavorite] = useTransition();
  const [isCompletedPending, startCompleted] = useTransition();
  const [view, setView] = useState<"learn" | "explore">(
    opening.curatedVariations.length > 0 ? "learn" : "explore",
  );

  const defaultVariation = useMemo<OpeningVariationView | null>(
    () =>
      opening.curatedVariations.find((variation) => variation.isMainLine) ??
      opening.curatedVariations[0] ??
      opening.referenceVariations.find(
        (variation) =>
          opening.mainLineMoves !== null &&
          variation.moves.trim() === opening.mainLineMoves?.trim(),
      ) ??
      opening.referenceVariations[0] ??
      null,
    [opening],
  );
  const [selectedVariationId, setSelectedVariationId] = useState<string | null>(
    defaultVariation?.id ?? null,
  );
  const selectedVariation = useMemo(
    () =>
      opening.curatedVariations.find(
        (variation) => variation.id === selectedVariationId,
      ) ??
      defaultVariation,
    [defaultVariation, opening.curatedVariations, selectedVariationId],
  );

  const userSide = boardSideFromColor(opening.side);

  const definition = useMemo(() => {
    const moves =
      selectedVariation?.moves ??
      opening.mainLineMoves ??
      (defaultVariation ? defaultVariation.moves : null);
    if (!moves || splitSanLine(moves).length === 0) return null;
    const title = selectedVariation?.name ?? `${opening.name} main line`;
    return buildOpeningVariationSession({
      lessonKey: `opening:${opening.slug}:${selectedVariation?.id ?? "main"}`,
      openingSlug: opening.slug,
      title: opening.name,
      subtitle: title,
      description: selectedVariation?.description ?? opening.description,
      userSide,
      moves,
      annotations: selectedVariation?.annotations ?? [],
      includeIntroStep: true,
      introTitle: title,
      introText: opening.description,
      sourceName: selectedVariation?.sourceName ?? opening.sourceName ?? undefined,
      sourceUrl: selectedVariation?.sourceUrl ?? opening.sourceUrl ?? undefined,
      sourceLicense:
        selectedVariation?.sourceLicense ?? opening.sourceLicense ?? undefined,
      metadata: {
        opening: opening.name,
        variation: title,
        eco: selectedVariation?.ecoCode ?? opening.ecoCode ?? "",
      },
    });
  }, [defaultVariation, opening, selectedVariation, userSide]);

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

  const leading = (
    <Button
      asChild
      variant="ghost"
      size="icon-sm"
      className="shrink-0 rounded-xl"
      title="Back to opening library"
    >
      <Link href="/learn/openings" aria-label="Back to opening library">
        <ArrowLeft className="size-4" aria-hidden="true" />
      </Link>
    </Button>
  );

  const practiceHref = `/learn/openings/practice?opening=${opening.slug}&side=${opening.side}`;

  const headerActions =
    view === "learn" && definition ? (
      <>
        <Button asChild size="sm" className="h-9 rounded-xl">
          <Link href={practiceHref}>
            <Dumbbell className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Practice</span>
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 rounded-xl"
          onClick={() => setView("explore")}
          title="Explore every variation on the board"
        >
          <Compass className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Explore</span>
        </Button>
      </>
    ) : (
      <>
        {definition ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-xl"
            onClick={() => setView("learn")}
            title="Learn this line step by step"
          >
            <GraduationCap className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Learn</span>
          </Button>
        ) : null}
        <Button asChild size="sm" className="h-9 rounded-xl">
          <Link href={practiceHref}>
            <Dumbbell className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Practice</span>
          </Link>
        </Button>
      </>
    );

  const metaPanel = (
    <div className="space-y-3">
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
      <p className="text-sm leading-relaxed text-muted-foreground">
        {opening.description}
      </p>
      <div className="flex flex-wrap gap-2">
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
      </div>
      {selectedVariation ? (
        <div className="rounded-lg border border-border bg-muted/20 p-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Selected line
          </p>
          <p className="mt-0.5 text-sm font-medium">{selectedVariation.name}</p>
          <p className="mt-1 font-mono text-[0.68rem] leading-relaxed text-muted-foreground">
            {splitSanLine(selectedVariation.moves).slice(0, 12).join(" ")}
            {splitSanLine(selectedVariation.moves).length > 12 ? " …" : ""}
          </p>
        </div>
      ) : null}
    </div>
  );

  const variationsPanel = (
    <div className="space-y-3">
      {opening.curatedVariations.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Curated variations
          </p>
          <div className="space-y-1">
            {opening.curatedVariations.map((variation) => {
              const active = variation.id === selectedVariation?.id;
              return (
                <button
                  key={variation.id}
                  type="button"
                  onClick={() => {
                    setSelectedVariationId(variation.id);
                    if (view !== "learn") setView("learn");
                  }}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "border-primary/40 bg-primary/10"
                      : "border-border bg-muted/20 hover:bg-muted/50"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium">{variation.name}</span>
                    {variation.isMainLine ? (
                      <Badge variant="secondary" className="h-4 px-1.5 py-0 text-[0.58rem]">
                        Main
                      </Badge>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-[0.65rem] text-muted-foreground">
                    {splitSanLine(variation.moves).length} plies
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      <div className="space-y-1.5 border-t border-border pt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Reference database
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {opening.referenceTotal} verified Lichess reference lines are available
          in the explorer.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          onClick={() => setView("explore")}
        >
          <Compass className="size-3.5" aria-hidden="true" />
          Open variation explorer
        </Button>
        <Button asChild size="sm" variant="ghost" className="w-full">
          <Link href={`/learn/openings/explorer?q=${encodeURIComponent(opening.name)}`}>
            Search all reference lines
          </Link>
        </Button>
      </div>
    </div>
  );

  const infoPanel = (
    <div className="space-y-4 text-sm">
      {opening.history ? (
        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Historical context
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {opening.history}
          </p>
        </section>
      ) : null}
      {opening.strategicPlans.length > 0 ? (
        <section className="space-y-1.5 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Strategic plans
          </h3>
          <BulletList items={opening.strategicPlans} />
        </section>
      ) : null}
      {opening.pawnStructures.length > 0 ? (
        <section className="space-y-1.5 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Typical pawn structures
          </h3>
          <BulletList items={opening.pawnStructures} />
        </section>
      ) : null}
      {opening.tacticalMotifs.length > 0 ? (
        <section className="space-y-1.5 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Tactical motifs
          </h3>
          <BulletList items={opening.tacticalMotifs} />
        </section>
      ) : null}
      {opening.strengths.length > 0 ? (
        <section className="space-y-1.5 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Strengths
          </h3>
          <BulletList items={opening.strengths} />
        </section>
      ) : null}
      {opening.weaknesses.length > 0 ? (
        <section className="space-y-1.5 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Weaknesses
          </h3>
          <BulletList items={opening.weaknesses} />
        </section>
      ) : null}
      {opening.commonMistakes.length > 0 ? (
        <section className="space-y-1.5 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Common mistakes
          </h3>
          <BulletList items={opening.commonMistakes} />
        </section>
      ) : null}
      {!opening.isCurated ? (
        <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
          {opening.name} is part of Chesslyte&apos;s searchable opening
          encyclopedia. Every variation is a verified legal line with its ECO
          code and source attribution from the Lichess opening database (CC0).
        </p>
      ) : null}
    </div>
  );

  const sourcePanel = (
    <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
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
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          ) : (
            opening.sourceName
          )}
        </p>
      ) : null}
      {opening.sourceLicense ? <p>License: {opening.sourceLicense}</p> : null}
      {opening.sourceNotes ? <p>{opening.sourceNotes}</p> : null}
      <p>
        Reference data:{" "}
        <a
          href="https://github.com/lichess-org/chess-openings"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
        >
          lichess-org/chess-openings (CC0)
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </p>
    </div>
  );

  if (view === "explore" || !definition) {
    return (
      <OpeningBoardExplorer
        openingId={opening.id}
        openingName={opening.name}
        openingSlug={opening.slug}
        openingSide={opening.side}
        mainLineMoves={opening.mainLineMoves}
        curatedVariations={opening.curatedVariations}
        referenceVariations={opening.referenceVariations}
        repertoires={repertoires}
        leading={leading}
        headerActions={headerActions}
      />
    );
  }

  return (
    <LearningSessionEngine
      key={`${opening.slug}:${selectedVariation?.id ?? "main"}`}
      definition={definition}
      leading={leading}
      headerActions={headerActions}
      sidePanelExtra={metaPanel}
      extraPanels={[
        {
          id: "variations",
          label: "Variations",
          description: "Curated lines and reference explorer",
          icon: <Check className="size-4" aria-hidden="true" />,
          content: variationsPanel,
        },
        {
          id: "info",
          label: "Opening guide",
          description: "History, plans, structures, and motifs",
          icon: <BookOpen className="size-4" aria-hidden="true" />,
          content: infoPanel,
        },
        {
          id: "source",
          label: "Source & attribution",
          description: "Data provenance and license",
          icon: <ExternalLink className="size-4" aria-hidden="true" />,
          content: sourcePanel,
        },
      ]}
    />
  );
}
