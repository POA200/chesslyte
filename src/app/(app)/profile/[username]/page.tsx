import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProfileView } from "@/components/profile/profile-view";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth/session";
import { getProfilePageData } from "@/server/db/queries/profile";

interface ProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({
  params,
}: ProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  return { title: `${decodeURIComponent(username)} · Profile` };
}

export default async function PublicProfilePage({ params }: ProfilePageProps) {
  const user = await requireUser();
  const { username } = await params;
  let decoded = username;
  try {
    decoded = decodeURIComponent(username);
  } catch {
    decoded = username;
  }
  const data = await getProfilePageData({
    username: decoded,
    viewerId: user.id,
  });
  if (!data) notFound();

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm" className="-ml-2 h-8 px-2">
        <Link href="/leaderboard">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to leaderboard
        </Link>
      </Button>
      <ProfileView data={data} />
    </div>
  );
}
