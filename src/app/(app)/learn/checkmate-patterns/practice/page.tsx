import type { Metadata } from "next";
import { CheckmatePracticeWorkspace } from "@/components/checkmate/checkmate-practice-workspace";
import { getCheckmatePracticeData } from "@/server/db/queries/checkmate";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Checkmate Practice",
};

export default async function CheckmatePracticePage({
  searchParams,
}: {
  searchParams: Promise<{ exercise?: string | string[] }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const requested = Array.isArray(params.exercise)
    ? params.exercise[0]
    : params.exercise;
  const data = await getCheckmatePracticeData(user.id);
  return (
    <CheckmatePracticeWorkspace data={data} initialExerciseId={requested} />
  );
}
