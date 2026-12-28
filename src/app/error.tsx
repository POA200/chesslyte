"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-16 items-center px-4 sm:px-6 lg:px-8">
        <BrandLogo href="/" />
      </header>
      <main
        id="main-content"
        className="flex flex-1 items-center justify-center px-4 py-16"
      >
        <ErrorState
          className="w-full max-w-lg"
          title="Something went wrong"
          description="An unexpected error interrupted this page. You can try again, or head back home."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={() => reset()} className="h-10 px-4">
                Try again
              </Button>
              <Button asChild variant="outline" className="h-10 px-4">
                <Link href="/">Back to home</Link>
              </Button>
            </div>
          }
        />
      </main>
    </div>
  );
}
