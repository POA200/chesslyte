# Puzzle data

Chesslyte's puzzle academy uses real puzzles from the
[Lichess open puzzle database](https://database.lichess.org/#puzzles)
(CC0 1.0 Universal / Public Domain).

## Vendored subset

- File: `lichess-puzzles.csv.zst` (29,013 puzzles, 1.6 MB compressed)
- Full source archive downloaded on 2026-12-29 from
  `https://database.lichess.org/lichess_db_puzzle.csv.zst`
- Full archive size: 311,006,374 bytes, SHA-256
  `5ca83388981ff2f480ebc2e18f532bef820ec89312ec0583cd5c19a9d52ef12a`
  (6,217,718 puzzle rows, header:
  `PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate`)
- Subset selection: deterministic FNV-1a hash sample (`hash(PuzzleId) % 250 == 0`),
  all 1,839 daily puzzles, plus capped samples for mate-in-4, mate-in-5,
  underpromotion, en passant, castling, smothered mate, double check,
  intermezzo, clearance, and trapped-piece themes. Every selected row was
  validated with chess.js: FEN is legal and every solution move is legal from
  the previous position (0 invalid rows).
- Rows retain their original Lichess `PuzzleId`, FEN, move sequence, rating,
  rating deviation, popularity, play count, themes, game URL, opening tags, and
  daily date.

## Import pipeline

`npm run puzzles:import` imports the vendored subset. The pipeline accepts any
Lichess-format `.csv` or `.csv.zst` file:

```bash
npm run puzzles:import -- --file path/to/lichess_db_puzzle.csv.zst
npm run puzzles:import -- --download          # download the full dataset first
npm run puzzles:import -- --limit 5000 --offset 5000   # incremental slice
npm run puzzles:import -- --min-rating 1000 --max-rating 1800
```

The importer streams rows, validates FEN and every solution move with chess.js,
derives Chesslyte categories and difficulty from real Lichess rating/themes,
stores source and license metadata with every puzzle, deduplicates by the
unique Lichess `PuzzleId`, and skips records that already exist in the
database. Invalid rows are skipped and reported; no random or synthetic
positions are generated.

Optional `AcceptedLines` CSV column (added by custom datasets) can contain
additional UCI solution lines separated by `|`; each is validated with chess.js
and stored for alternative accepted lines. The Lichess dataset itself provides
one mainline per puzzle.

`prisma/seed.ts` imports this vendored subset automatically after openings and
traps, so `npm run db:seed` prepares a complete local database.
