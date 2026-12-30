import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OpeningDetail } from "@/components/openings/opening-detail";
import {
  getOpeningDetail,
  getOpeningNameForMetadata,
  listRepertoires,
} from "@/server/db/queries/openings";
import { requireUser } from "@/server/auth/session";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const name = await getOpeningNameForMetadata(slug);
  return { title: name ?? "Opening" };
}

export default async function OpeningDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requireUser();
  const { slug } = await params;
  const [opening, repertoires] = await Promise.all([
    getOpeningDetail(slug, user.id),
    listRepertoires(user.id),
  ]);
  if (!opening) notFound();

  return (
    <OpeningDetail
      opening={opening}
      repertoires={repertoires.map((repertoire) => ({
        id: repertoire.id,
        name: repertoire.name,
        side: repertoire.side,
        itemCount: repertoire.itemCount,
      }))}
    />
  );
}
