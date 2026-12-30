import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StyleDetailWorkspace } from "@/components/styles/style-detail-workspace";
import { getStyleDetail, getStyleTitle } from "@/server/db/queries/styles";
import { requireUser } from "@/server/auth/session";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = await getStyleTitle(slug);
  return { title: title ? `${title} Style · Chess Styles` : "Chess Style" };
}

export default async function ChessStylePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  const user = await requireUser();
  const { slug } = await params;
  const query = await searchParams;
  const modeValue = Array.isArray(query.mode) ? query.mode[0] : query.mode;
  const style = await getStyleDetail(slug, user.id);
  if (!style) notFound();
  return (
    <StyleDetailWorkspace
      style={style}
      initialMode={modeValue === "practice" ? "practice" : "learn"}
    />
  );
}
