import type { Metadata } from "next";
import { ProfileForm } from "@/components/settings/profile-form";
import { SettingsSection } from "@/components/settings/settings-section";
import { requireUser } from "@/server/auth/session";
import { getProfileSettings } from "@/server/db/queries/settings";

export const metadata: Metadata = {
  title: "Profile settings",
};

export default async function SettingsProfilePage() {
  const user = await requireUser();
  const profile = (await getProfileSettings(user.id)) ?? {
    displayName: user.displayName,
    bio: null,
    avatarUrl: user.avatarUrl,
  };

  return (
    <SettingsSection
      title="Profile"
      description="This information appears on your profile and in the app header."
    >
      <ProfileForm
        initialDisplayName={profile.displayName}
        initialBio={profile.bio}
        initialAvatarUrl={profile.avatarUrl}
      />
    </SettingsSection>
  );
}
