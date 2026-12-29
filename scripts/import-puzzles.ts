import "dotenv/config";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  downloadPuzzleDataset,
  importPuzzlesFromFile,
} from "../src/server/content/import-puzzles";

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith("--")) continue;
    const key = item.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      index += 1;
    }
  }
  return args;
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to import puzzles.");
  }
  const args = parseArgs(process.argv.slice(2));
  const contentRoot = path.join(process.cwd(), "content", "puzzles");
  const defaultFile = path.join(contentRoot, "lichess-puzzles.csv.zst");
  let filePath =
    typeof args.file === "string"
      ? path.resolve(args.file)
      : defaultFile;

  if (args.download) {
    const destination = path.join(contentRoot, "lichess_db_puzzle.csv.zst");
    let lastLogged = 0;
    console.log("Downloading Lichess puzzle database...");
    await downloadPuzzleDataset(destination, {
      onProgress: (bytes) => {
        if (bytes - lastLogged >= 25 * 1024 * 1024) {
          lastLogged = bytes;
          console.log(`  downloaded ${(bytes / 1024 / 1024).toFixed(0)} MB`);
        }
      },
    });
    if (typeof args.file !== "string") {
      filePath = destination;
    }
  }

  const limit = typeof args.limit === "string" ? Number(args.limit) : undefined;
  const offset = typeof args.offset === "string" ? Number(args.offset) : undefined;
  if (limit !== undefined && (!Number.isFinite(limit) || limit < 1)) {
    throw new Error("--limit must be a positive number.");
  }
  if (offset !== undefined && (!Number.isFinite(offset) || offset < 0)) {
    throw new Error("--offset must be a non-negative number.");
  }
  const minRating =
    typeof args["min-rating"] === "string" ? Number(args["min-rating"]) : undefined;
  const maxRating =
    typeof args["max-rating"] === "string" ? Number(args["max-rating"]) : undefined;

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    console.log(`Importing puzzles from ${filePath}${limit ? ` (limit ${limit})` : ""}...`);
    const stats = await importPuzzlesFromFile(prisma, filePath, {
      limit,
      offset,
      minRating,
      maxRating,
      onProgress: (progress) => {
        console.log(
          `  processed ${progress.totalRows}, inserted ${progress.inserted}, existing ${progress.existing}, invalid ${progress.invalid}`,
        );
      },
    });
    console.log(
      `Puzzle import complete: ${stats.inserted} inserted, ${stats.existing} already present (skipped), ${stats.invalid} invalid rows skipped, ${stats.totalRows} rows processed.`,
    );
    if (stats.errors.length > 0) {
      console.log("First skipped rows:");
      for (const error of stats.errors.slice(0, 10)) {
        console.log(`  line ${error.lineNumber}: ${error.reason}`);
      }
    }
    if (stats.inserted === 0 && stats.existing === 0 && stats.invalid > 0) {
      throw new Error("No valid puzzle records were imported.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Puzzle import failed:", error);
  process.exitCode = 1;
});
