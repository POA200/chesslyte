import type { Metadata } from "next";
import { AppearanceForm } from "@/components/settings/appearance-form";
import { SettingsSection } from "@/components/settings/settings-section";
import { requireUser } from "@/server/auth/session";
import { getPreferences } from "@/server/db/queries/settings";

export const metadata: Metadata = {
  title: "Appearance",
};

export default async function SettingsAppearancePage() {
  const user = await requireUser();
  const preferences = await getPreferences(user.id);

  return (
    <SettingsSection
      title="Appearance"
      description="Choose how Chesslyte looks. Your choice is saved to your account and follows you across devices."
    >
      <AppearanceForm initialTheme={preferences.theme} />
    </SettingsSection>
  );
}
