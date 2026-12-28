import Link from "next/link";
import { Compass } from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-16 items-center px-4 sm:px-6 lg:px-8">
        <BrandLogo href="/" />
      </header>
      <main
        id="main-content"
        className="flex flex-1 flex-col items-center justify-center px-4 py-16 text-center"
      >
        <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Compass className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          404
        </p>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
          This square is empty.
        </h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground text-pretty">
          The page you were looking for doesn&apos;t exist or has moved. Head
          back to familiar ground.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Button asChild className="h-10 px-4">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
          <Button asChild variant="outline" className="h-10 px-4">
            <Link href="/">Back to home</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
