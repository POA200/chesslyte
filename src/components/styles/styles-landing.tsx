"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Layers,
  Palette,
  Play,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MasteryDots } from "@/components/academy/mastery-dots";
import { masteryLabel } from "@/modules/academy/progress";
import type { ChessStyleLandingData } from "@/modules/chess-styles/types";

export function StylesLanding({ data }: { data: ChessStyleLandingData }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Playing styles</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.overview.totalStyles}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Annotated examples</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.overview.examples}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Historical games</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.overview.historicalGames}
            </p>
          </CardContent>
        </Card>
        <Card size="sm" className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-xs text-muted-foreground">Average mastery</p>
            <p className="text-2xl font-semibold tabular-nums">
              {data.overview.masteryAverage.toFixed(1)}
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                / 5
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {data.overview.assessmentAvailable ? (
        <Card className="border-primary/25 bg-primary/[0.04] shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardCheck className="size-5 text-primary" aria-hidden="true" />
              Optional playing-tendencies assessment
            </CardTitle>
            <CardDescription>
              Work through practical positions and choose the moves or plans you
              would naturally consider. Your choices are recorded as playing
              tendencies — not fixed labels or judgments about your personality
              — and you can use the result to find styles to train next.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/learn/chess-styles/assessment">
                <ClipboardCheck className="size-3.5" aria-hidden="true" />
                Take the assessment
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/learn/chess-styles/profile">
                View my style profile
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {!data.hasContent ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="size-5 text-primary" aria-hidden="true" />
              No chess styles imported yet
            </CardTitle>
            <CardDescription>
              Structured content lives in{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                content/chess-styles/styles.json
              </code>
              . Run{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                npm run content:import
              </code>{" "}
              to validate and import the style academy.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <section aria-labelledby="styles-heading" className="space-y-3">
          <div className="space-y-1">
            <h2
              id="styles-heading"
              className="font-heading text-lg font-semibold tracking-tight"
            >
              Explore playing styles
            </h2>
            <p className="text-sm text-muted-foreground">
              Each style lesson explains the philosophy, typical plans, strengths,
              weaknesses, annotated positions, alternative move comparisons, and
              practical exercises with genuine Stockfish evaluation.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.styles.map((style) => (
              <Card
                key={style.id}
                size="sm"
                className="flex flex-col shadow-none transition-colors hover:border-primary/40"
              >
                <CardHeader className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Palette className="size-4 text-primary" aria-hidden="true" />
                        {style.name}
                      </CardTitle>
                    </div>
                    {style.completed ? (
                      <CheckCircle2
                        className="size-5 shrink-0 text-success"
                        aria-label="Practised and completed"
                      />
                    ) : null}
                  </div>
                  <CardDescription className="leading-relaxed">
                    {style.tagline}
                  </CardDescription>
                </CardHeader>
                <CardContent className="mt-auto space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="outline" className="gap-1 text-[0.65rem]">
                      <Layers className="size-3" aria-hidden="true" />
                      {style.subtopicCount} topics
                    </Badge>
                    <Badge variant="outline" className="gap-1 text-[0.65rem]">
                      <BookOpen className="size-3" aria-hidden="true" />
                      {style.exampleCount} examples
                    </Badge>
                    {style.gameCount > 0 ? (
                      <Badge variant="outline" className="gap-1 text-[0.65rem]">
                        <Trophy className="size-3" aria-hidden="true" />
                        {style.gameCount} game{style.gameCount === 1 ? "" : "s"}
                      </Badge>
                    ) : null}
                    <Badge variant="outline" className="text-[0.65rem]">
                      {style.exerciseCount} exercises
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 p-2">
                    <div className="space-y-0.5">
                      <p className="text-[0.68rem] text-muted-foreground">
                        Style mastery
                      </p>
                      <MasteryDots mastery={style.mastery} showLabel />
                    </div>
                    <div className="text-right">
                      <p className="text-[0.68rem] text-muted-foreground">Accuracy</p>
                      <p className="text-sm font-semibold tabular-nums">
                        {style.attempts > 0 ? `${style.accuracy}%` : "—"}
                      </p>
                    </div>
                  </div>
                  <p className="text-[0.68rem] text-muted-foreground">
                    {style.attempts > 0
                      ? `${masteryLabel(style.mastery)} · ${style.correct}/${style.attempts} correct`
                      : "Not practised yet"}
                  </p>
                  <div className="flex gap-2">
                    <Button asChild size="sm" variant="outline" className="flex-1">
                      <Link href={`/learn/chess-styles/${style.id}`}>
                        Explore style
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button asChild size="sm" className="flex-1">
                      <Link href={`/learn/chess-styles/${style.id}?mode=practice`}>
                        <Play className="size-3.5" aria-hidden="true" />
                        Practise
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
