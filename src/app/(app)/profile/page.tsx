import type { Metadata } from "next";
import { ProfileView } from "@/components/profile/profile-view";
import { ErrorState } from "@/components/shared/error-state";
import { requireUser } from "@/server/auth/session";
import { getProfilePageData } from "@/server/db/queries/profile";

export const metadata: Metadata = {
  title: "Profile",
};

export default async function ProfilePage() {
  const user = await requireUser();
  const data = await getProfilePageData({ viewerId: user.id });

  if (!data) {
    return (
      <ErrorState
        title="Profile unavailable"
        description="We couldn't load your profile right now. Please refresh the page."
      />
    );
  }

  return <ProfileView data={data} />;
}
