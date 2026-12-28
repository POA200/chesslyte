"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, fieldDescribedBy } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { PasswordInput } from "@/components/shared/password-input";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { loginAction } from "@/server/actions/auth";
import { fieldError, initialFormState } from "@/types";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction] = useActionState(loginAction, initialFormState);
  const identifierError = fieldError(state, "identifier");
  const passwordError = fieldError(state, "password");

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <FormMessage message={state.message} />

      <Field
        id="login-identifier"
        label="Email or username"
        error={identifierError}
      >
        <Input
          id="login-identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoFocus
          spellCheck={false}
          required
          defaultValue={state.values?.identifier ?? ""}
          aria-invalid={identifierError ? true : undefined}
          aria-describedby={fieldDescribedBy("login-identifier", identifierError)}
          placeholder="you@example.com or username"
          className="h-10"
        />
      </Field>

      <Field id="login-password" label="Password" error={passwordError}>
        <PasswordInput
          id="login-password"
          name="password"
          autoComplete="current-password"
          required
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={fieldDescribedBy("login-password", passwordError)}
        />
      </Field>

      <SubmitButton className="h-10 w-full" pendingLabel="Signing in…">
        Sign in
      </SubmitButton>

      <p className="text-center text-sm text-muted-foreground">
        New to Chesslyte?{" "}
        <Link
          href="/register"
          className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
