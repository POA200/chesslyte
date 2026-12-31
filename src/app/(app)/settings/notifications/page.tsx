import type { Metadata } from "next";
import { NotificationsForm } from "@/components/settings/notifications-form";
import { SettingsSection } from "@/components/settings/settings-section";
import { requireUser } from "@/server/auth/session";
import { getPrivacySettings } from "@/server/db/queries/settings";

export const metadata: Metadata = {
  title: "Notification settings",
};

export default async function SettingsNotificationsPage() {
  const user = await requireUser();
  const settings = await getPrivacySettings(user.id);
  return (
    <SettingsSection
      title="Notifications"
      description="Choose which in-app notifications you receive. Critical account and game actions remain visible in the interface."
    >
      <NotificationsForm initialSettings={settings} />
    </SettingsSection>
  );
}
