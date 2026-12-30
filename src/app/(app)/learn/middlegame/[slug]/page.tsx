import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AcademyLessonDetail } from "@/components/academy/academy-lesson-detail";
import {
  getAcademyLessonDetail,
  getAcademyLessonTitle,
} from "@/server/db/queries/academy";
import { requireUser } from "@/server/auth/session";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = await getAcademyLessonTitle("middlegame", slug);
  return { title: title ?? "Middlegame Lesson" };
}

export default async function MiddlegameLessonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requireUser();
  const { slug } = await params;
  const lesson = await getAcademyLessonDetail("middlegame", slug, user.id);
  if (!lesson) notFound();

  return <AcademyLessonDetail lesson={lesson} />;
}
