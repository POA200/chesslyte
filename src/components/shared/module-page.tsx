import Link from "next/link";
import { ArrowLeft, Database } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleStatusBadge } from "@/components/shared/status-badge";
import type { ModuleDefinition } from "@/modules/types";

interface ModulePageProps {
  module: ModuleDefinition;
  backHref?: string;
  backLabel?: string;
}

export function ModulePage({
  module,
  backHref,
  backLabel = "Back",
}: ModulePageProps) {
  const Icon = module.icon;

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        {backHref ? (
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {backLabel}
          </Link>
        ) : null}

        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
            <Icon className="size-6" aria-hidden="true" />
          </span>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
                {module.name}
              </h1>
              <ModuleStatusBadge status={module.status} />
            </div>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground text-pretty sm:text-base">
              {module.summary}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>What this module will include</CardTitle>
            <CardDescription>
              Planned capabilities for a future milestone.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {module.plannedFeatures.map((feature) => (
                <li
                  key={feature}
                  className="flex items-start gap-3 text-sm leading-relaxed"
                >
                  <span
                    className="mt-[0.4rem] size-1.5 shrink-0 rounded-full bg-primary/60"
                    aria-hidden="true"
                  />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardContent className="flex h-full items-center">
            <EmptyState
              compact
              icon={Icon}
              title="Nothing to explore yet"
              description="This module hasn't been built yet. We'd rather show an honest placeholder than simulated lessons, games, or scores."
              className="w-full border-0 bg-transparent px-0 py-2"
            />
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-start sm:p-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Database className="size-4" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-medium">Foundation in place</p>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            The route, navigation entry, module boundary, and database
            foundations exist. The {module.name.toLowerCase()} experience will be
            delivered in a later milestone.
          </p>
        </div>
      </div>
    </div>
  );
}
