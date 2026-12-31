"use client";

import { useActionState } from "react";
import { Field, fieldDescribedBy } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { PasswordInput } from "@/components/shared/password-input";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { changeUsernameAction } from "@/server/actions/settings";
import { fieldError, initialFormState } from "@/types";

export function ChangeUsernameForm({ currentUsername }: { currentUsername: string }) {
  const [state, formAction] = useActionState(changeUsernameAction, initialFormState);
  const usernameError = fieldError(state, "username");
  const passwordError = fieldError(state, "currentPassword");
  return (
    <form action={formAction} className="space-y-5">
      <FormMessage
        tone={state.status === "success" ? "success" : "error"}
        message={state.message}
      />
      <Field
        id="username"
        label="New username"
        error={usernameError}
        hint="3–30 characters: letters, numbers, underscores, or hyphens. This also changes your login username and profile URL."
      >
        <Input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          required
          minLength={3}
          maxLength={30}
          defaultValue={currentUsername}
          aria-invalid={usernameError ? true : undefined}
          aria-describedby={fieldDescribedBy("username", usernameError, "3–30 characters: letters, numbers, underscores, or hyphens.")}
          className="h-10"
        />
      </Field>
      <Field id="currentPassword" label="Current password" error={passwordError}>
        <PasswordInput
          id="currentPassword"
          name="currentPassword"
          autoComplete="current-password"
          required
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={fieldDescribedBy("currentPassword", passwordError)}
        />
      </Field>
      <SubmitButton className="h-10 px-4" pendingLabel="Updating username…">
        Update username
      </SubmitButton>
    </form>
  );
}
