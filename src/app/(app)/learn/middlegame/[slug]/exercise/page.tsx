import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { AcademyNav } from "@/components/academy/academy-nav";
import { MiddlegameExercise } from "@/components/academy/middlegame-exercise";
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
  return { title: title ? `${title} — Exercise` : "Middlegame Exercise" };
}

export default async function MiddlegameExercisePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requireUser();
  const { slug } = await params;
  const lesson = await getAcademyLessonDetail("middlegame", slug, user.id);
  if (!lesson) notFound();
  const exercise = lesson.content.exercise;
  if (exercise.kind !== "best-move") notFound();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Best-move exercise"
        description="Find the move that best meets the lesson's strategic or tactical criteria, then compare your choice with the candidate list and Stockfish analysis."
      />
      <AcademyNav />
      <MiddlegameExercise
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
