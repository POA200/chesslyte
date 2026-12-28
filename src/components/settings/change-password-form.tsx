"use client";

import { useActionState } from "react";
import { Field, fieldDescribedBy } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { PasswordInput } from "@/components/shared/password-input";
import { SubmitButton } from "@/components/shared/submit-button";
import { changePasswordAction } from "@/server/actions/settings";
import { fieldError, initialFormState } from "@/types";

export function ChangePasswordForm() {
  const [state, formAction] = useActionState(
    changePasswordAction,
    initialFormState,
  );
  const currentError = fieldError(state, "currentPassword");
  const newError = fieldError(state, "newPassword");
  const confirmError = fieldError(state, "confirmPassword");

  return (
    <form action={formAction} className="space-y-5">
      <FormMessage
        tone={state.status === "success" ? "success" : "error"}
        message={state.message}
      />

      <Field
        id="currentPassword"
        label="Current password"
        error={currentError}
      >
        <PasswordInput
          id="currentPassword"
          name="currentPassword"
          autoComplete="current-password"
          required
          aria-invalid={currentError ? true : undefined}
          aria-describedby={fieldDescribedBy(
            "currentPassword",
            currentError,
          )}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="newPassword"
          label="New password"
          error={newError}
          hint="At least 8 characters."
        >
          <PasswordInput
            id="newPassword"
            name="newPassword"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            aria-invalid={newError ? true : undefined}
            aria-describedby={fieldDescribedBy(
              "newPassword",
              newError,
              "At least 8 characters.",
            )}
          />
        </Field>

        <Field
          id="confirmPassword"
          label="Confirm new password"
          error={confirmError}
        >
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            required
            aria-invalid={confirmError ? true : undefined}
            aria-describedby={fieldDescribedBy(
              "confirmPassword",
              confirmError,
            )}
          />
        </Field>
      </div>

      <SubmitButton className="h-10 px-4" pendingLabel="Updating password…">
        Update password
      </SubmitButton>
    </form>
  );
}
