import type { Metadata } from "next";
import { ChangePasswordForm } from "@/components/settings/change-password-form";
import { ChangeUsernameForm } from "@/components/settings/change-username-form";
import { DeleteAccountForm } from "@/components/settings/delete-account-form";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { formatLongDate } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { getAccountJoinedAt } from "@/server/db/queries/settings";

export const metadata: Metadata = {
  title: "Account settings",
};

export default async function SettingsAccountPage() {
  const user = await requireUser();
  const joinedAt = await getAccountJoinedAt(user.id);

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Account"
        description="Your sign-in details. You can log in with either your email address or your username."
      >
        <dl className="divide-y divide-border rounded-xl border border-border">
          <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-sm text-muted-foreground">Username</dt>
            <dd className="text-sm font-medium">@{user.username}</dd>
          </div>
          <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-sm text-muted-foreground">Email</dt>
            <dd className="break-all text-sm font-medium">{user.email}</dd>
          </div>
          {joinedAt ? (
            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-muted-foreground">Member since</dt>
              <dd className="text-sm font-medium">{formatLongDate(joinedAt)}</dd>
            </div>
          ) : null}
        </dl>
      </SettingsSection>

      <SettingsSection
        title="Change username"
        description="Choose a new unique username. Your current password is required."
      >
        <ChangeUsernameForm currentUsername={user.username} />
      </SettingsSection>

      <SettingsSection
        title="Change password"
        description="Choose a new password. Changing it signs out your other devices."
      >
        <ChangePasswordForm />
      </SettingsSection>

      <SettingsSection
        title="Export your data"
        description="Download a JSON copy of your profile, settings, activity, training progress, and games stored on Chesslyte."
      >
        <Button asChild variant="outline" className="h-10 px-4">
          <a href="/api/account/export" download>
            Download data export (JSON)
          </a>
        </Button>
      </SettingsSection>

      <SettingsSection
        title="Delete account"
        description="Permanently remove your account and all related data. This cannot be undone."
      >
        <DeleteAccountForm />
      </SettingsSection>
    </div>
  );
}
