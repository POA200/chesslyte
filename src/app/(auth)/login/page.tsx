import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { getSafeRedirectPath } from "@/lib/redirect";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const next = getSafeRedirectPath(params.next);

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Welcome back
        </h1>
        <p className="text-sm text-muted-foreground">
          Sign in to continue your training.
        </p>
      </div>
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
        <LoginForm next={next} />
      </div>
    </div>
  );
}
