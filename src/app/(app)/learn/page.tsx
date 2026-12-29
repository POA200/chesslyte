import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { ModuleStatusBadge } from "@/components/shared/status-badge";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Learn",
};

const learningPaths = [
  moduleRegistry.openings,
  moduleRegistry.traps,
  moduleRegistry.middlegame,
  moduleRegistry.endgame,
  moduleRegistry.checkmatePatterns,
  moduleRegistry.chessStyles,
  moduleRegistry.practice,
];

export default function LearnPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Learn"
        description="Structured paths from opening ideas to endgame technique. Each path tells you honestly what is available, and progress across the academies is tracked in one place."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/learn/progress">
              My learning progress
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      <section aria-label="Learning paths" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {learningPaths.map((module) => {
          const Icon = module.icon;
          const href = module.route ?? "/learn";

          return (
            <Link
              key={module.id}
              href={href}
              className="group flex flex-col gap-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 transition-colors hover:ring-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <ModuleStatusBadge status={module.status} />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-heading text-base font-semibold tracking-tight">
                  {module.name}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
                  {module.summary}
                </p>
              </div>
              <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary">
                View module
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          );
        })}
      </section>

      <section className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:flex-row sm:items-start sm:p-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Compass className="size-4" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-medium">How this hub will grow</p>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            Lessons, drills, and review share one progress system, so the time
            you spend on any path contributes to your study activity. Paths
            marked “Planned” have their foundation in place but no lesson
            content yet; available modules load validated content from the
            database.
          </p>
        </div>
      </section>
    </div>
  );
}
