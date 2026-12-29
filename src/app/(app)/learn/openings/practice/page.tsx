import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { OpeningsNav } from "@/components/openings/openings-nav";
import { OpeningPractice } from "@/components/openings/opening-practice";
import {
  listCuratedOpeningsForPractice,
  listRepertoires,
} from "@/server/db/queries/openings";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Opening Practice",
};

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export default async function OpeningPracticePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const [repertoires, curatedOpenings] = await Promise.all([
    listRepertoires(user.id),
    listCuratedOpeningsForPractice(user.id),
  ]);
  const sideParam = firstParam(params.side);
  const side = sideParam === "WHITE" || sideParam === "BLACK" ? sideParam : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opening practice"
        description="Train your repertoire or curated opening lines. The app plays the opponent's moves and expects you to find your side's continuation, with hints, incorrect-move feedback, mastery levels, and spaced repetition."
      />
      <OpeningsNav />
      <OpeningPractice
        repertoires={repertoires}
        curatedOpenings={curatedOpenings}
        initialRepertoireId={firstParam(params.repertoire)}
        initialOpeningSlug={firstParam(params.opening)}
        initialSide={side}
        initialLineId={firstParam(params.line)}
      />
    </div>
  );
}
