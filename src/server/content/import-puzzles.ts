import { createReadStream, existsSync, mkdirSync, renameSync, createWriteStream } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import readline from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createZstdDecompress } from "node:zlib";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  parsePuzzleCsvHeader,
  parsePuzzleCsvLine,
  type PuzzleImportError,
  type PuzzleImportRecord,
} from "@/modules/puzzles/content-parse";

export const LICHESS_PUZZLE_DOWNLOAD_URL =
  "https://database.lichess.org/lichess_db_puzzle.csv.zst";

export interface PuzzleImportStats {
  totalRows: number;
  inserted: number;
  existing: number;
  invalid: number;
  batches: number;
  errors: PuzzleImportError[];
}

export interface PuzzleImportOptions {
  sourceRetrievedAt?: Date;
  batchSize?: number;
  limit?: number;
  offset?: number;
  minRating?: number;
  maxRating?: number;
  onProgress?: (stats: PuzzleImportStats) => void;
}

function hasZstdBinary(): boolean {
  try {
    return spawnSync("zstd", ["--version"], { stdio: "ignore" }).status === 0;
  } catch {
    return false;
  }
}

export function openPuzzleCsvStream(filePath: string): {
  lines: AsyncIterable<string>;
  close: () => void;
} {
  const isZst = filePath.toLowerCase().endsWith(".zst");
  if (!isZst) {
    const stream = createReadStream(filePath, { encoding: "utf8" });
    return {
      lines: stream,
      close: () => stream.destroy(),
    };
  }

  if (hasZstdBinary()) {
    const child = spawn("zstd", ["-dc", filePath], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    let exitError: Error | null = null;
    const exitPromise = new Promise<void>((resolve, reject) => {
      child.on("error", (error) => {
        exitError = error;
        reject(error);
      });
      child.on("close", (code) => {
        if (code === 0) resolve();
        else {
          const error = new Error(
            `zstd exited with code ${code}: ${stderr.trim() || "unknown error"}`,
          );
          exitError = error;
          reject(error);
        }
      });
    });
    const output = child.stdout;
    output.on("end", () => {
      void exitPromise.catch(() => {});
    });
    return {
      lines: output,
      close: () => {
        if (exitError) return;
        child.kill();
      },
    };
  }

  const stream = createReadStream(filePath).pipe(createZstdDecompress());
  return {
    lines: stream,
    close: () => stream.destroy(),
  };
}

function toCreateInput(
  record: PuzzleImportRecord,
  sourceRetrievedAt: Date,
): Prisma.PuzzleCreateManyInput {
  return {
    externalId: record.externalId,
    fen: record.fen,
    solution: record.solutionSan,
    movesUci: record.movesUci,
    ...(record.acceptedLines
      ? { acceptedLines: record.acceptedLines as unknown as Prisma.InputJsonValue }
      : {}),
    themes: record.themes,
    categories: record.categories,
    primaryCategory: record.primaryCategory,
    objective: record.objective,
    rating: record.rating,
    ratingDeviation: record.ratingDeviation,
    popularity: record.popularity,
    nbPlays: record.nbPlays,
    difficulty: record.difficulty,
    sideToMove: record.sideToMove,
    gameUrl: record.gameUrl,
    openingTags: record.openingTags,
    dailyDate: record.dailyDate,
    source: record.source,
    sourceName: record.sourceName,
    sourceUrl: record.sourceUrl,
    sourceLicense: record.sourceLicense,
    sourceNotes: record.sourceNotes,
    sourceRetrievedAt,
    isPublished: true,
  };
}

async function flushPuzzleBatch(
  prisma: PrismaClient,
  records: PuzzleImportRecord[],
  sourceRetrievedAt: Date,
  stats: PuzzleImportStats,
): Promise<void> {
  if (records.length === 0) return;
  const unique = new Map<string, PuzzleImportRecord>();
  for (const record of records) unique.set(record.externalId, record);
  const list = [...unique.values()];
  const existing = await prisma.puzzle.findMany({
    where: { externalId: { in: list.map((record) => record.externalId) } },
    select: { externalId: true },
  });
  const existingIds = new Set(
    existing.map((row) => row.externalId).filter((id): id is string => Boolean(id)),
  );
  const newRecords = list.filter((record) => !existingIds.has(record.externalId));
  stats.existing += list.length - newRecords.length;
  if (newRecords.length > 0) {
    const result = await prisma.puzzle.createMany({
      data: newRecords.map((record) => toCreateInput(record, sourceRetrievedAt)),
      skipDuplicates: true,
    });
    stats.inserted += result.count;
    stats.existing += newRecords.length - result.count;
  }
  stats.batches += 1;
}

export async function importPuzzlesFromLines(
  prisma: PrismaClient,
  lines: AsyncIterable<string>,
  options: PuzzleImportOptions = {},
): Promise<PuzzleImportStats> {
  const batchSize = Math.max(1, options.batchSize ?? 500);
  const sourceRetrievedAt = options.sourceRetrievedAt ?? new Date();
  const stats: PuzzleImportStats = {
    totalRows: 0,
    inserted: 0,
    existing: 0,
    invalid: 0,
    batches: 0,
    errors: [],
  };
  let header = null as ReturnType<typeof parsePuzzleCsvHeader> | null;
  let lineNumber = 0;
  let batch: PuzzleImportRecord[] = [];
  let processedRows = 0;
  const offset = Math.max(0, options.offset ?? 0);
  const limit = options.limit ?? null;

  for await (const rawLine of lines) {
    lineNumber += 1;
    const line = rawLine.replace(/\r$/, "");
    if (!line.trim()) continue;
    if (!header) {
      header = parsePuzzleCsvHeader(line);
      continue;
    }
    if (stats.totalRows < offset) {
      stats.totalRows += 1;
      continue;
    }
    if (limit !== null && processedRows >= limit) break;
    stats.totalRows += 1;
    processedRows += 1;
    try {
      const record = parsePuzzleCsvLine(line, header);
      if (options.minRating !== undefined && record.rating < options.minRating) {
        continue;
      }
      if (options.maxRating !== undefined && record.rating > options.maxRating) {
        continue;
      }
      batch.push(record);
      if (batch.length >= batchSize) {
        await flushPuzzleBatch(prisma, batch, sourceRetrievedAt, stats);
        batch = [];
        options.onProgress?.(stats);
      }
    } catch (error) {
      stats.invalid += 1;
      if (stats.errors.length < 25) {
        stats.errors.push({
          lineNumber,
          externalId: line.split(",", 1)[0]?.slice(0, 80),
          reason: error instanceof Error ? error.message : "Invalid puzzle row",
        });
      }
    }
  }
  if (!header) {
    throw new Error("Puzzle CSV file is empty or missing a header row.");
  }
  if (batch.length > 0) {
    await flushPuzzleBatch(prisma, batch, sourceRetrievedAt, stats);
    options.onProgress?.(stats);
  }
  return stats;
}

export async function importPuzzlesFromFile(
  prisma: PrismaClient,
  filePath: string,
  options: PuzzleImportOptions = {},
): Promise<PuzzleImportStats> {
  if (!existsSync(filePath)) {
    throw new Error(`Puzzle dataset file not found: ${filePath}`);
  }
  const { lines } = openPuzzleCsvStream(filePath);
  const stream = readline.createInterface({ input: lines as NodeJS.ReadableStream, crlfDelay: Infinity });
  try {
    return await importPuzzlesFromLines(prisma, stream, options);
  } finally {
    stream.close();
  }
}

export async function downloadPuzzleDataset(
  destination: string,
  options: {
    url?: string;
    onProgress?: (downloadedBytes: number) => void;
  } = {},
): Promise<{ path: string; bytes: number }> {
  const url = options.url ?? LICHESS_PUZZLE_DOWNLOAD_URL;
  mkdirSync(path.dirname(destination), { recursive: true });
  const tempPath = `${destination}.partial`;
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(
      `Failed to download puzzle dataset (${response.status} ${response.statusText}).`,
    );
  }
  let bytes = 0;
  const progress = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      options.onProgress?.(bytes);
      controller.enqueue(chunk);
    },
  });
  try {
    await pipeline(
      Readable.fromWeb(response.body.pipeThrough(progress) as never),
      createWriteStream(tempPath),
    );
    renameSync(tempPath, destination);
    return { path: destination, bytes };
  } catch (error) {
    try {
      const fs = await import("node:fs");
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // ignore cleanup errors
    }
    throw error;
  }
}
