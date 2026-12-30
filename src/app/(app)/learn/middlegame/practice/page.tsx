import type { Metadata } from "next";
import { AcademyPracticeQueue } from "@/components/academy/academy-practice-queue";
import {
  MiddlegamePlayground,
  type PlaygroundPosition,
} from "@/components/academy/middlegame-playground";
import { getAcademyPracticeItems } from "@/server/db/queries/academy";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Middlegame Practice",
};

export default async function MiddlegamePracticePage() {
  const user = await requireUser();
  const items = await getAcademyPracticeItems("middlegame", user.id);
  const positions: PlaygroundPosition[] = items
    .filter((item) => item.exercise.kind === "best-move")
    .map((item) => {
      const exercise = item.exercise;
      return {
        slug: item.slug,
        title: item.title,
        prompt: exercise.kind === "best-move" ? exercise.prompt : "",
        fen: exercise.kind === "best-move" ? exercise.fen : "",
      };
    });

  return (
    <MiddlegamePlayground
      positions={positions}
      queueContent={<AcademyPracticeQueue items={items} track="middlegame" />}
    />
  );
}
