# Chesslyte content sources

This directory holds the source data used to build the opening library and trap
library through the content-import pipeline (`npm run content:import` or
`npm run db:seed`). The pipeline validates every move with chess.js and writes
the resulting records plus attribution metadata into PostgreSQL.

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

## Verification

- `tests/openings-content.test.ts` validates curated openings, annotations,
  Lichess TSV parsing, user PGN/SAN input, trap lines/defenses, spaced
  repetition math, and the opening variation tree.
- `tests/traps-stockfish.test.ts` runs the bundled Stockfish 19 Lite engine to
  verify mating trap lines, winning evaluations for non-mating trap endings,
  and playable defensive continuations.
