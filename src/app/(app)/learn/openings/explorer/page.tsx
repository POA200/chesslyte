import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { OpeningsNav } from "@/components/openings/openings-nav";
import { VariationExplorer } from "@/components/openings/variation-explorer";
import { listReferenceVariationsForExplorer } from "@/server/db/queries/openings";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Variation Explorer",
};

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function VariationExplorerPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const params = await searchParams;
  const lines = await listReferenceVariationsForExplorer();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Variation explorer"
        description="Search and inspect every named line in the Lichess opening database (CC0) on an interactive board. Each variation is stored with its ECO code, move sequence, and source attribution."
      />
      <OpeningsNav />
      <VariationExplorer lines={lines} initialQuery={firstParam(params.q)} />
    </div>
  );
}
