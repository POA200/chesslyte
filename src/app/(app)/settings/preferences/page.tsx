import type { Metadata } from "next";
import { PreferencesForm } from "@/components/settings/preferences-form";
import { SettingsSection } from "@/components/settings/settings-section";
import { requireUser } from "@/server/auth/session";
import { getPreferences } from "@/server/db/queries/settings";

export const metadata: Metadata = {
  title: "Preferences",
};

export default async function SettingsPreferencesPage() {
  const user = await requireUser();
  const preferences = await getPreferences(user.id);

  return (
    <SettingsSection
      title="Study preferences"
      description="Defaults used across lessons, puzzles, and games as those modules arrive."
    >
      <PreferencesForm initialPreferences={preferences} />
    </SettingsSection>
  );
}
