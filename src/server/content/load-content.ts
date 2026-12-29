import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  parseCuratedOpenings,
  parseLichessTsv,
  parseTraps,
} from "@/modules/openings/content-parse";
import type {
  CuratedOpening,
  ReferenceLine,
  TrapContent,
} from "@/modules/openings/types";

export interface LoadedContent {
  curatedOpenings: CuratedOpening[];
  traps: TrapContent[];
  referenceLines: ReferenceLine[];
}

export function loadContentFromDisk(
  contentRoot: string = path.join(process.cwd(), "content"),
): LoadedContent {
  const curatedDir = path.join(contentRoot, "openings", "curated");
  const curatedFiles = readdirSync(curatedDir)
    .filter((file) => file.endsWith(".json"))
    .sort();
  const curatedOpenings: CuratedOpening[] = [];
  const seenSlugs = new Set<string>();
  for (const file of curatedFiles) {
    const raw = JSON.parse(
      readFileSync(path.join(curatedDir, file), "utf8"),
    ) as unknown;
    for (const opening of parseCuratedOpenings(raw)) {
      if (seenSlugs.has(opening.slug)) {
        throw new Error(`Duplicate curated opening slug across files: ${opening.slug}`);
      }
      seenSlugs.add(opening.slug);
      curatedOpenings.push(opening);
    }
  }

  const trapsRaw = JSON.parse(
    readFileSync(path.join(contentRoot, "traps", "traps.json"), "utf8"),
  ) as unknown;
  const traps = parseTraps(trapsRaw);

  const lichessDir = path.join(contentRoot, "openings", "lichess");
  const tsvFiles = readdirSync(lichessDir)
    .filter((file) => file.endsWith(".tsv"))
    .sort();
  const referenceLines: ReferenceLine[] = [];
  for (const file of tsvFiles) {
    const tsv = readFileSync(path.join(lichessDir, file), "utf8");
    referenceLines.push(...parseLichessTsv(tsv));
  }

  return { curatedOpenings, traps, referenceLines };
}
