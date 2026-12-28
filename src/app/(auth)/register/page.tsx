import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Create account",
};

export default function RegisterPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Create your account
        </h1>
        <p className="text-sm text-muted-foreground">
          Start learning chess with intention.
        </p>
      </div>
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
        <RegisterForm />
      </div>
    </div>
  );
}
