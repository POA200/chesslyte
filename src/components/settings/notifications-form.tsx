"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/shared/form-message";
import { SubmitButton } from "@/components/shared/submit-button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateNotificationSettingsAction } from "@/server/actions/settings";
import type { PrivacySettings } from "@/server/db/queries/settings";
import { initialFormState } from "@/types";

const ITEMS = [
  {
    name: "notifyFriendRequests",
    label: "Friend requests",
    description: "New incoming friend requests and accepted requests.",
  },
  {
    name: "notifyGameInvitations",
    label: "Game invitations",
    description: "When a friend invites you to a multiplayer game.",
  },
  {
    name: "notifyRematches",
    label: "Rematches",
    description: "When an opponent requests a rematch after a completed game.",
  },
  {
    name: "notifyAchievements",
    label: "Achievements",
    description: "When you unlock a new achievement.",
  },
  {
    name: "notifyTrainingMilestones",
    label: "Training milestones",
    description: "When you reach your daily training goal.",
  },
  {
    name: "notifyDailyReminders",
    label: "Daily reminders",
    description: "One in-app reminder on days when you have not trained yet.",
  },
] as const;

export function NotificationsForm({
  initialSettings,
}: {
  initialSettings: PrivacySettings;
}) {
  const [state, formAction] = useActionState(
    updateNotificationSettingsAction,
    initialFormState,
  );
  return (
    <form action={formAction} className="space-y-5">
      <FormMessage
        tone={state.status === "success" ? "success" : "error"}
        message={state.message}
      />
      <div className="space-y-3">
        {ITEMS.map((item) => (
          <div
            key={item.name}
            className="flex items-start justify-between gap-4 rounded-xl border border-border/70 px-4 py-3"
          >
            <div className="space-y-0.5">
              <Label htmlFor={item.name}>{item.label}</Label>
              <p
                id={`${item.name}-description`}
                className="text-xs leading-relaxed text-muted-foreground"
              >
                {item.description}
              </p>
            </div>
            <Switch
              id={item.name}
              name={item.name}
              value="true"
              defaultChecked={initialSettings[item.name]}
              aria-describedby={`${item.name}-description`}
            />
          </div>
        ))}
      </div>
      <SubmitButton className="h-10 px-4" pendingLabel="Saving…">
        Save notification settings
      </SubmitButton>
    </form>
  );
}
