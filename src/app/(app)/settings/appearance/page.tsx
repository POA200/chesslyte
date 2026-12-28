import type { Metadata } from "next";
import { AppearanceForm } from "@/components/settings/appearance-form";
import { SettingsSection } from "@/components/settings/settings-section";

export const metadata: Metadata = {
  title: "Appearance",
};

export default function SettingsAppearancePage() {
  return (
    <SettingsSection
      title="Appearance"
      description="Choose how Chesslyte looks on this device."
    >
      <AppearanceForm />
    </SettingsSection>
  );
}
