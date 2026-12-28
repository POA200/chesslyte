"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, fieldDescribedBy } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { PasswordInput } from "@/components/shared/password-input";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { registerAction } from "@/server/actions/auth";
import { fieldError, initialFormState } from "@/types";

export function RegisterForm() {
  const [state, formAction] = useActionState(registerAction, initialFormState);
  const usernameError = fieldError(state, "username");
  const emailError = fieldError(state, "email");
  const passwordError = fieldError(state, "password");
  const confirmPasswordError = fieldError(state, "confirmPassword");

  return (
    <form action={formAction} className="space-y-5">
      <FormMessage message={state.message} />

      <Field
        id="register-username"
        label="Username"
        error={usernameError}
        hint="3–20 characters. Letters, numbers, and underscores."
      >
        <Input
          id="register-username"
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoFocus
          spellCheck={false}
          required
          minLength={3}
          maxLength={20}
          defaultValue={state.values?.username ?? ""}
          aria-invalid={usernameError ? true : undefined}
          aria-describedby={fieldDescribedBy(
            "register-username",
            usernameError,
            "3–20 characters. Letters, numbers, and underscores.",
          )}
          placeholder="your_username"
          className="h-10"
        />
      </Field>

      <Field id="register-email" label="Email" error={emailError}>
        <Input
          id="register-email"
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          defaultValue={state.values?.email ?? ""}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={fieldDescribedBy("register-email", emailError)}
          placeholder="you@example.com"
          className="h-10"
        />
      </Field>

      <Field
        id="register-password"
        label="Password"
        error={passwordError}
        hint="At least 8 characters."
      >
        <PasswordInput
          id="register-password"
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={fieldDescribedBy(
            "register-password",
            passwordError,
            "At least 8 characters.",
          )}
        />
      </Field>

      <Field
        id="register-confirm-password"
        label="Confirm password"
        error={confirmPasswordError}
      >
        <PasswordInput
          id="register-confirm-password"
          name="confirmPassword"
          autoComplete="new-password"
          required
          aria-invalid={confirmPasswordError ? true : undefined}
          aria-describedby={fieldDescribedBy(
            "register-confirm-password",
            confirmPasswordError,
          )}
        />
      </Field>

      <SubmitButton className="h-10 w-full" pendingLabel="Creating account…">
        Create account
      </SubmitButton>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
