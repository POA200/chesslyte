import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { BrandMark } from "@/components/shared/brand-mark";
import { ModuleStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { moduleRegistry } from "@/modules/registry";
import { getSessionUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Chesslyte — Learn chess with intention",
};

const featuredModules = [
  moduleRegistry.openings,
  moduleRegistry.puzzles,
  moduleRegistry.multiplayer,
  moduleRegistry.analysis,
  moduleRegistry.progress,
  moduleRegistry.leaderboards,
];

const principles = [
  "Structured learning paths",
  "Focused, honest practice",
  "Built to grow with you",
];

export default async function LandingPage() {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <BrandLogo href="/" />
          <nav aria-label="Account" className="flex items-center gap-1.5">
            <Button
              asChild
              variant="ghost"
              className="h-9 px-3 text-muted-foreground hover:text-foreground"
            >
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild className="h-9 px-4">
              <Link href="/register">Get started</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pb-24 sm:pt-24 lg:px-8">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium text-primary">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Foundation release
            </span>
            <h1 className="mt-5 font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              Learn chess with intention.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
              Chesslyte brings structured learning paths, focused practice, and
              friendly games into one calm workspace. It is being built
              deliberately, milestone by milestone — and nothing here pretends
              to be finished before it is.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button asChild className="h-10 px-5">
                <Link href="/register">
                  Create your account
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-10 px-5">
                <Link href="/login">Sign in</Link>
              </Button>
            </div>
            <ul className="mt-8 flex flex-col items-center gap-2 text-sm text-muted-foreground sm:flex-row sm:gap-5">
              {principles.map((principle) => (
                <li key={principle} className="flex items-center gap-1.5">
                  <Check
                    className="size-3.5 text-primary"
                    aria-hidden="true"
                  />
                  {principle}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-y border-border/70 bg-muted/30 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
                Built around how people actually improve
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground text-pretty sm:text-base">
                Every area of Chesslyte is being built deliberately. Here is what
                is on the roadmap, labelled honestly while it is in progress.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featuredModules.map((module) => {
                const Icon = module.icon;
                return (
                  <article
                    key={module.id}
                    className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <ModuleStatusBadge status={module.status} />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-heading text-base font-semibold tracking-tight">
                        {module.name}
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
                        {module.summary}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="rounded-3xl border border-border bg-card px-6 py-10 text-center sm:px-12 sm:py-14">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              Start building your chess foundation.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty sm:text-base">
              Create an account to set up your profile and preferences today.
              Learning, puzzles, and play arrive as the next milestones ship.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button asChild className="h-10 px-5">
                <Link href="/register">Create your account</Link>
              </Button>
              <Button asChild variant="outline" className="h-10 px-5">
                <Link href="/login">Sign in</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <BrandMark className="size-7 rounded-lg p-1" />
            <span className="font-medium text-foreground">Chesslyte</span>
          </div>
          <p className="text-xs sm:text-sm">
            Built calmly, milestone by milestone.
          </p>
          <div className="flex items-center gap-4 text-xs sm:text-sm">
            <Link
              href="/login"
              className="transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="transition-colors hover:text-foreground"
            >
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
