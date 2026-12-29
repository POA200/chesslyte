import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TrapDetail } from "@/components/traps/trap-detail";
import {
  getTrapDetail,
  getTrapTitleForMetadata,
} from "@/server/db/queries/openings";
import { requireUser } from "@/server/auth/session";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = await getTrapTitleForMetadata(slug);
  return { title: title ? `${title} · Opening Trap` : "Opening Trap" };
}

export default async function TrapDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requireUser();
  const { slug } = await params;
  const trap = await getTrapDetail(slug, user.id);
  if (!trap) notFound();
  return <TrapDetail trap={trap} />;
}
