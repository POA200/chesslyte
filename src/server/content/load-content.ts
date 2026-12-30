import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  parseCuratedOpenings,
  parseLichessTsv,
  parseTraps,
} from "@/modules/openings/content-parse";
import { parseAcademyContentFile } from "@/modules/academy/content-parse";
import { parseCheckmatePatternsContent } from "@/modules/checkmate-patterns/content-parse";
import { parseChessStylesContent } from "@/modules/chess-styles/content-parse";
import type {
  CheckmatePatternDefinition,
} from "@/modules/checkmate-patterns/types";
import type {
  ChessStyleDefinition,
  StyleAssessmentExercise,
} from "@/modules/chess-styles/types";
import type { AcademyLessonContent } from "@/modules/academy/types";
import type {
  CuratedOpening,
  ReferenceLine,
  TrapContent,
} from "@/modules/openings/types";

export interface LoadedContent {
  curatedOpenings: CuratedOpening[];
  traps: TrapContent[];
  referenceLines: ReferenceLine[];
  academyLessons: AcademyLessonContent[];
  checkmatePatterns: CheckmatePatternDefinition[];
  chessStyles: ChessStyleDefinition[];
  styleAssessmentExercises: StyleAssessmentExercise[];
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

  const academyDir = path.join(contentRoot, "academy");
  const academyLessons: AcademyLessonContent[] = [];
  const seenAcademySlugs = new Set<string>();
  let academyFiles: string[] = [];
  try {
    academyFiles = readdirSync(academyDir)
      .filter((file) => file.endsWith(".json"))
      .sort();
  } catch {
    academyFiles = [];
  }
  for (const file of academyFiles) {
    const raw = JSON.parse(
      readFileSync(path.join(academyDir, file), "utf8"),
    ) as unknown;
    const parsed = parseAcademyContentFile(raw);
    for (const lesson of parsed.lessons) {
      if (seenAcademySlugs.has(lesson.slug)) {
        throw new Error(`Duplicate academy lesson slug across files: ${lesson.slug}`);
      }
      seenAcademySlugs.add(lesson.slug);
      academyLessons.push(lesson);
    }
  }

  const checkmatePatternsRaw = JSON.parse(
    readFileSync(
      path.join(contentRoot, "checkmate-patterns", "patterns.json"),
      "utf8",
    ),
  ) as unknown;
  const checkmatePatterns = parseCheckmatePatternsContent(
    checkmatePatternsRaw,
  ).patterns;

  const chessStylesRaw = JSON.parse(
    readFileSync(path.join(contentRoot, "chess-styles", "styles.json"), "utf8"),
  ) as unknown;
  const chessStylesContent = parseChessStylesContent(chessStylesRaw);

  return {
    curatedOpenings,
    traps,
    referenceLines,
    academyLessons,
    checkmatePatterns,
    chessStyles: chessStylesContent.styles,
    styleAssessmentExercises: chessStylesContent.assessment,
  };
}
