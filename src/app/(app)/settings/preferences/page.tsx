import type { Metadata } from "next";
import { PreferencesForm } from "@/components/settings/preferences-form";
import { SettingsSection } from "@/components/settings/settings-section";
import { requireUser } from "@/server/auth/session";
import { getAiSettingsForUser } from "@/server/ai/settings";
import { getPreferences } from "@/server/db/queries/settings";

export const metadata: Metadata = {
  title: "Preferences",
};

export default async function SettingsPreferencesPage() {
  const user = await requireUser();
  const [preferences, aiSettings] = await Promise.all([
    getPreferences(user.id),
    getAiSettingsForUser(user.id),
  ]);

  return (
    <SettingsSection
      title="Preferences"
      description="Customise boards, gameplay behaviour, training defaults, and AI assistance. Changes apply across Chesslyte and are saved to your account."
    >
      <PreferencesForm
        initialPreferences={preferences}
        initialAi={{
          enabled: aiSettings.enabled,
          explanationStyle:
            aiSettings.explanationStyle === "ADVANCED" ? "ADVANCED" : "BEGINNER",
        }}
      />
    </SettingsSection>
  );
}
