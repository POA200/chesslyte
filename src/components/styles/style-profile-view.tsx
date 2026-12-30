"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  ClipboardCheck,
  RefreshCw,
  Target,
  TrendingUp,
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
import type { StyleProfileSummary } from "@/modules/chess-styles/types";
import { startNewStyleAssessmentSessionAction } from "@/server/actions/styles";

function formatCompletedAt(iso: string | null | undefined): string | null {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return null;
  }
}

export function StyleProfileView({
  profile,
  completedAt,
  completedSessions,
  showRetake = true,
  onRetakeSuccess,
}: {
  profile: StyleProfileSummary;
  completedAt?: string | null;
  completedSessions?: number;
  showRetake?: boolean;
  onRetakeSuccess?: () => void;
}) {
  const router = useRouter();
  const [retaking, setRetaking] = useState(false);
  const completedLabel = formatCompletedAt(completedAt);

  const handleRetake = async () => {
    setRetaking(true);
    try {
      const result = await startNewStyleAssessmentSessionAction();
      if (!result.ok) {
        toast.error(result.error);
        setRetaking(false);
        return;
      }
      onRetakeSuccess?.();
      router.push("/learn/chess-styles/assessment");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not start a new assessment.",
      );
      setRetaking(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="shadow-none">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="size-5 text-primary" aria-hidden="true" />
                Your playing tendencies
              </CardTitle>
              <CardDescription>
                Based on {profile.answered} of {profile.total} assessment
                positions
                {completedLabel ? ` · completed ${completedLabel}` : ""}
                {completedSessions && completedSessions > 1
                  ? ` · ${completedSessions} completed run${completedSessions === 1 ? "" : "s"}`
                  : ""}
                .
              </CardDescription>
            </div>
            {showRetake ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleRetake}
                disabled={retaking}
              >
                <RefreshCw
                  className={retaking ? "size-3.5 animate-spin" : "size-3.5"}
                  aria-hidden="true"
                />
                {retaking ? "Starting…" : "Retake assessment"}
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
            <AlertCircle
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p>{profile.disclaimer}</p>
          </div>

          <div className="space-y-3">
            {profile.results.map((result) => (
              <div key={result.tendency} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{result.label}</span>
                    <Badge variant="outline" className="text-[0.65rem]">
                      {result.share}% of weighted choices
                    </Badge>
                  </div>
                  <Link
                    href={`/learn/chess-styles/${result.styleId}`}
                    className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Explore {result.styleName}
                  </Link>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width]"
                    style={{ width: `${result.share}%` }}
                  />
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {result.description}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {profile.weakerAreas.length > 0 ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Target className="size-5 text-primary" aria-hidden="true" />
              Areas you can train next
            </CardTitle>
            <CardDescription>
              These tendencies appeared least often in your assessment choices.
              Practising them is optional and can broaden your range — it is not
              a prescription or a label.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {profile.weakerAreas.map((area) => (
              <div
                key={area.tendency}
                className="flex flex-col gap-2 rounded-xl border border-border bg-muted/20 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{area.label}</p>
                  <Badge variant="outline">{area.share}%</Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {area.description}
                </p>
                <Button asChild size="sm" variant="outline" className="mt-auto w-full">
                  <Link href={`/learn/chess-styles/${area.styleId}`}>
                    Train {area.styleName}
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card className="shadow-none">
        <CardContent className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 text-sm">
            <TrendingUp className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <p className="text-muted-foreground">
              Want to revisit the style lessons before training? Every style
              includes annotated examples, alternative move comparisons, and
              Stockfish-evaluated positions.
            </p>
          </div>
          <Button asChild size="sm" variant="outline" className="shrink-0">
            <Link href="/learn/chess-styles">
              <ClipboardCheck className="size-3.5" aria-hidden="true" />
              Browse styles
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
