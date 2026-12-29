# Chesslyte content sources

This directory holds the source data used to build the opening library, trap
library, and puzzle academy through the import pipelines (`npm run
content:import`, `npm run puzzles:import`, or `npm run db:seed`). The pipelines
validate every move with chess.js and write the resulting records plus
attribution metadata into PostgreSQL.

## Opening data

- `openings/curated/*.json` — original Chesslyte editorial guides for 23 core
  opening families. Each opening contains description, historical context,
  strategic plans, pawn structures, tactical motifs, strengths, weaknesses,
  common mistakes, recommended skill level, and curated variations with
  per-move explanations. Every variation is checked for legality and every
  annotation is checked against its ply before import.
- `openings/lichess/a.tsv` … `e.tsv` — vendored copy of the
  [Lichess chess-openings](https://github.com/lichess-org/chess-openings)
  dataset at commit `48a8c0e733facfdc9a3723fe882e51ec28014074`
  (retrieved 2026-12-29). The dataset is released under CC0 1.0 Universal
  (Public Domain); see `openings/lichess/README.md` for the upstream README.
  It contains 3,865 named lines with ECO codes, names, and PGN move sequences.
  Lines matching one of the 23 curated families are attached to that curated
  opening as reference variations; all other families are imported as
  reference opening pages.

## Opening traps

- `traps/traps.json` — 13 verified practical opening traps. Each entry stores
  the trap name, associated opening, starting position, exact SAN sequence,
  critical mistake ply and explanation, tactical punishment, defensive
  continuation, per-move explanations, difficulty, and source metadata.
  Sources include Wikipedia articles (CC BY-SA 4.0, linked per trap), the
  Lichess opening database for opening names (CC0), and Stockfish 19 Lite
  verification of final positions and defensive lines as described in the
  README.

## Puzzle data

- `puzzles/lichess-puzzles.csv.zst` — validated 29,013-puzzle subset of the
  [Lichess open puzzle database](https://database.lichess.org/#puzzles) (CC0 1.0
  Universal, retrieved 2026-12-29). It preserves original Lichess IDs, FENs, UCI
  solution lines, ratings, themes, game URLs, opening tags, and daily dates.
  See `puzzles/README.md` for the source archive URL, SHA-256, sampling criteria,
  licensing, and import commands. `npm run puzzles:import` streams CSV or
  Zstandard files, validates each FEN and solution move with chess.js, maps
  themes to Chesslyte categories, and imports incrementally without duplicates.
  No synthetic or randomly generated puzzle positions are used.

## Verification

- `tests/openings-content.test.ts` validates curated openings, annotations,
  Lichess TSV parsing, user PGN/SAN input, trap lines/defenses, spaced
  repetition math, and the opening variation tree.
- `tests/traps-stockfish.test.ts` runs the bundled Stockfish 19 Lite engine to
  verify mating trap lines, winning evaluations for non-mating trap endings,
  and playable defensive continuations.
- `tests/puzzles.test.ts` validates the puzzle dataset (29,013 unique rows, all
  21 categories, required themes, sampled chess.js replay), category mapping,
  rating math, solution/alternative-line logic, content parsing, and incremental
  import deduplication.
- `tests/puzzle-attempts.test.ts` verifies idempotent attempt recording and
  first-rated-attempt-only rating updates.
