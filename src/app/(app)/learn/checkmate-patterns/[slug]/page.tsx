import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckmatePatternDetail } from "@/components/checkmate/checkmate-pattern-detail";
import {
  getCheckmatePatternDetail,
  getCheckmatePatternTitle,
} from "@/server/db/queries/checkmate";
import { requireUser } from "@/server/auth/session";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = await getCheckmatePatternTitle(slug);
  return { title: title ? `${title} · Checkmate Academy` : "Checkmate Pattern" };
}

export default async function CheckmatePatternPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requireUser();
  const { slug } = await params;
  const pattern = await getCheckmatePatternDetail(slug, user.id);
  if (!pattern) notFound();
  return <CheckmatePatternDetail pattern={pattern} />;
}
