"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

export default function AppError({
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
    <ErrorState
      title="We couldn't load this page"
      description="Something went wrong while loading your workspace. Try again, or return to the dashboard."
      action={
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button onClick={() => reset()} className="h-10 px-4">
            Try again
          </Button>
          <Button asChild variant="outline" className="h-10 px-4">
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      }
    />
  );
}
