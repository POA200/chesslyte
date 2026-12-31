"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/shared/form-message";
import { SubmitButton } from "@/components/shared/submit-button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { updatePrivacySettingsAction } from "@/server/actions/settings";
import type { PrivacySettings } from "@/server/db/queries/settings";
import { initialFormState } from "@/types";

function Toggle({
  name,
  label,
  description,
  defaultChecked,
}: {
  name: string;
  label: string;
  description: string;
  defaultChecked: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-border/70 px-4 py-3">
      <div className="space-y-0.5">
        <Label htmlFor={name}>{label}</Label>
        <p id={`${name}-description`} className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <Switch
        id={name}
        name={name}
        value="true"
        defaultChecked={defaultChecked}
        aria-describedby={`${name}-description`}
      />
    </div>
  );
}

export function PrivacyForm({ initialPrivacy }: { initialPrivacy: PrivacySettings }) {
  const [state, formAction] = useActionState(
    updatePrivacySettingsAction,
    initialFormState,
  );
  return (
    <form action={formAction} className="space-y-5">
      <FormMessage
        tone={state.status === "success" ? "success" : "error"}
        message={state.message}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profileVisibility">Profile visibility</Label>
          <Select
            name="profileVisibility"
            defaultValue={initialPrivacy.profileVisibility}
          >
            <SelectTrigger id="profileVisibility" className="h-10 w-full">
              <SelectValue placeholder="Choose profile visibility" />
            </SelectTrigger>
            <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
              <SelectItem value="PUBLIC">Public — anyone can view</SelectItem>
              <SelectItem value="FRIENDS">Friends only</SelectItem>
              <SelectItem value="PRIVATE">Private — only you</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="gameVisibility">Game history visibility</Label>
          <Select name="gameVisibility" defaultValue={initialPrivacy.gameVisibility}>
            <SelectTrigger id="gameVisibility" className="h-10 w-full">
              <SelectValue placeholder="Choose game visibility" />
            </SelectTrigger>
            <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
              <SelectItem value="PUBLIC">Public</SelectItem>
              <SelectItem value="FRIENDS">Friends only</SelectItem>
              <SelectItem value="PRIVATE">Private — only you</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-3">
        <Toggle
          name="allowFriendRequests"
          label="Allow friend requests"
          description="When off, other players cannot send you new friend requests."
          defaultChecked={initialPrivacy.allowFriendRequests}
        />
        <Toggle
          name="showOnlineStatus"
          label="Show online status"
          description="Let friends see whether you are currently online."
          defaultChecked={initialPrivacy.showOnlineStatus}
        />
        <Toggle
          name="aiHistoryEnabled"
          label="Save AI conversation history"
          description="When off, new AI conversations are not stored on your account and existing history is hidden from the assistant history list."
          defaultChecked={initialPrivacy.aiHistoryEnabled}
        />
      </div>

      <SubmitButton className="h-10 px-4" pendingLabel="Saving…">
        Save privacy settings
      </SubmitButton>
    </form>
  );
}
