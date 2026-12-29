import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { AcademyNav } from "@/components/academy/academy-nav";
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
        fen: exercise.fen,
      };
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Middlegame practice"
        description="Solve strategic positions, compare candidate moves, see why alternatives are inferior, and play selected study positions out against Stockfish."
      />
      <AcademyNav />

      <section aria-labelledby="middle-practice-queue" className="space-y-3">
        <div className="space-y-1">
          <h2
            id="middle-practice-queue"
            className="font-heading text-lg font-semibold tracking-tight"
          >
            Strategic exercise queue
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Each exercise asks for the move that best fits the position&apos;s
            plan. After you answer, compare every candidate move, review the
            engine reference, and retry to build mastery.
          </p>
        </div>
        <AcademyPracticeQueue items={items} track="middlegame" />
      </section>

      <section aria-labelledby="middle-playground-heading" className="space-y-3">
        <div className="space-y-1">
          <h2
            id="middle-playground-heading"
            className="font-heading text-lg font-semibold tracking-tight"
          >
            Play study positions against Stockfish
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Choose any strategic position, play your ideas against the engine,
            and review live recommendations and evaluations. This playground is
            for open-ended exploration and does not affect lesson mastery.
          </p>
        </div>
        <MiddlegamePlayground positions={positions} />
      </section>
    </div>
  );
}
