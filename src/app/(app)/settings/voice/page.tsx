import type { Metadata } from "next";
import { SettingsSection } from "@/components/settings/settings-section";
import { VoiceSettingsForm } from "@/components/voice/voice-settings-form";
import { requireUser } from "@/server/auth/session";
import { getVoiceStatusForUser } from "@/server/voice/settings";

export const metadata: Metadata = {
  title: "Voice Coach",
};

export default async function SettingsVoicePage() {
  const user = await requireUser();
  const status = await getVoiceStatusForUser(user.id);

  return (
    <SettingsSection
      title="Voice Coach"
      description="Choose how Chesslyte narrates lessons, puzzles, drills, and game analysis. Preferences are saved to your account and apply across every learning module."
    >
      <VoiceSettingsForm status={status} />
    </SettingsSection>
  );
}
