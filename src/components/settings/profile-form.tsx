"use client";

import { useActionState, useState } from "react";
import { Field, fieldDescribedBy } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { SubmitButton } from "@/components/shared/submit-button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getInitials } from "@/lib/format";
import { updateProfileAction } from "@/server/actions/settings";
import { fieldError, initialFormState } from "@/types";

interface ProfileFormProps {
  initialDisplayName: string;
  initialBio: string | null;
  initialAvatarUrl: string | null;
}

export function ProfileForm({
  initialDisplayName,
  initialBio,
  initialAvatarUrl,
}: ProfileFormProps) {
  const [state, formAction] = useActionState(
    updateProfileAction,
    initialFormState,
  );
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl ?? "");
  const displayNameError = fieldError(state, "displayName");
  const bioError = fieldError(state, "bio");
  const avatarError = fieldError(state, "avatarUrl");

  return (
    <form action={formAction} className="space-y-5">
      <FormMessage
        tone={state.status === "success" ? "success" : "error"}
        message={state.message}
      />

      <div className="flex items-center gap-4">
        <Avatar size="lg" className="size-16 text-base">
          {avatarUrl.trim() ? (
            <AvatarImage src={avatarUrl.trim()} alt="" />
          ) : null}
          <AvatarFallback>{getInitials(displayName || initialDisplayName)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium">Avatar preview</p>
          <p className="text-xs text-muted-foreground">
            Provide an https image URL below. Leave blank to use your initials.
          </p>
        </div>
      </div>

      <Field
        id="displayName"
        label="Display name"
        error={displayNameError}
        hint="Shown on your profile and in the app header."
      >
        <Input
          id="displayName"
          name="displayName"
          type="text"
          autoComplete="name"
          required
          minLength={2}
          maxLength={50}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          aria-invalid={displayNameError ? true : undefined}
          aria-describedby={fieldDescribedBy(
            "displayName",
            displayNameError,
            "Shown on your profile and in the app header.",
          )}
          className="h-10"
        />
      </Field>

      <Field
        id="avatarUrl"
        label="Avatar image URL (optional)"
        error={avatarError}
        hint="Use an http(s) URL to an image. Leave blank to remove your avatar."
      >
        <Input
          id="avatarUrl"
          name="avatarUrl"
          type="url"
          inputMode="url"
          maxLength={500}
          value={avatarUrl}
          onChange={(event) => setAvatarUrl(event.target.value)}
          placeholder="https://example.com/avatar.png"
          aria-invalid={avatarError ? true : undefined}
          aria-describedby={fieldDescribedBy(
            "avatarUrl",
            avatarError,
            "Use an http(s) URL to an image. Leave blank to remove your avatar.",
          )}
          className="h-10"
        />
      </Field>

      <Field
        id="bio"
        label="Bio (optional)"
        error={bioError}
        hint="A short note about your chess journey. Up to 280 characters."
      >
        <Textarea
          id="bio"
          name="bio"
          defaultValue={initialBio ?? ""}
          maxLength={280}
          rows={4}
          aria-invalid={bioError ? true : undefined}
          aria-describedby={fieldDescribedBy(
            "bio",
            bioError,
            "A short note about your chess journey. Up to 280 characters.",
          )}
          placeholder="What are you working on?"
          className="min-h-24"
        />
      </Field>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton className="h-10 px-4" pendingLabel="Saving…">
          Save profile
        </SubmitButton>
        <p className="text-xs text-muted-foreground">
          Your username and email are managed in{" "}
          <a
            href="/settings/account"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Account
          </a>
          .
        </p>
      </div>
    </form>
  );
}
