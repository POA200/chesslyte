import type { Metadata } from "next";
import { PrivacyForm } from "@/components/settings/privacy-form";
import { SettingsSection } from "@/components/settings/settings-section";
import { requireUser } from "@/server/auth/session";
import { getPrivacySettings } from "@/server/db/queries/settings";

export const metadata: Metadata = {
  title: "Privacy settings",
};

export default async function SettingsPrivacyPage() {
  const user = await requireUser();
  const privacy = await getPrivacySettings(user.id);
  return (
    <SettingsSection
      title="Privacy"
      description="Control who can see your profile and game history, who can contact you, and how AI conversations are handled."
    >
      <PrivacyForm initialPrivacy={privacy} />
    </SettingsSection>
  );
}
