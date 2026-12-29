import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { AcademyNav } from "@/components/academy/academy-nav";
import { PlayVsEngine } from "@/components/academy/play-vs-engine";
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
  const title = await getAcademyLessonTitle("endgame", slug);
  return { title: title ? `${title} — Practice` : "Endgame Practice" };
}

export default async function EndgameDrillPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requireUser();
  const { slug } = await params;
  const lesson = await getAcademyLessonDetail("endgame", slug, user.id);
  if (!lesson) notFound();
  const exercise = lesson.content.exercise;
  if (exercise.kind !== "play-vs-engine") notFound();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Endgame drill"
        description="Play the position against Stockfish until the objective is achieved. You can adjust opponent strength, show hints, retry freely, and review live engine analysis."
      />
      <AcademyNav />
      <PlayVsEngine
        key={lesson.content.slug}
        lessonId={lesson.id}
        lessonSlug={lesson.content.slug}
        lessonTitle={lesson.content.title}
        exercise={exercise}
        initialProgress={lesson.progress}
        nextLesson={lesson.next}
      />
    </div>
  );
}
