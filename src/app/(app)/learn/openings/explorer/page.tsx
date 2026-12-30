import type { Metadata } from "next";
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
    <VariationExplorer lines={lines} initialQuery={firstParam(params.q)} />
  );
}
