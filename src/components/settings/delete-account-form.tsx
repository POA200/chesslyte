"use client";

import { useActionState } from "react";
import { Field, fieldDescribedBy } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { PasswordInput } from "@/components/shared/password-input";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { deleteAccountAction } from "@/server/actions/settings";
import { fieldError, initialFormState } from "@/types";

export function DeleteAccountForm() {
  const [state, formAction] = useActionState(deleteAccountAction, initialFormState);
  const passwordError = fieldError(state, "currentPassword");
  const confirmationError = fieldError(state, "confirmation");
  return (
    <form action={formAction} className="space-y-5">
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm leading-relaxed text-destructive">
        <p className="font-medium">This permanently deletes your account and all associated training data.</p>
        <p className="mt-1 text-xs">
          Games, progress, streaks, achievements, settings, and conversations are removed. This cannot be undone.
        </p>
      </div>
      <FormMessage
        tone={state.status === "success" ? "success" : "error"}
        message={state.message}
      />
      <Field id="deleteCurrentPassword" label="Current password" error={passwordError}>
        <PasswordInput
          id="deleteCurrentPassword"
          name="currentPassword"
          autoComplete="current-password"
          required
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={fieldDescribedBy("deleteCurrentPassword", passwordError)}
        />
      </Field>
      <Field
        id="confirmation"
        label="Type DELETE to confirm"
        error={confirmationError}
        hint="Enter DELETE in uppercase exactly to confirm permanent account deletion."
      >
        <Input
          id="confirmation"
          name="confirmation"
          type="text"
          autoComplete="off"
          required
          placeholder="DELETE"
          aria-invalid={confirmationError ? true : undefined}
          aria-describedby={fieldDescribedBy("confirmation", confirmationError, "Enter DELETE in uppercase exactly to confirm permanent account deletion.")}
          className="h-10 sm:max-w-48"
        />
      </Field>
      <SubmitButton variant="destructive" className="h-10 px-4" pendingLabel="Deleting account…">
        Permanently delete account
      </SubmitButton>
    </form>
  );
}
