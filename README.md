# Chesslyte

Chesslyte is a calm, structured chess learning and training workspace. This
repository contains:

- **Milestone 01 — Foundation & Design System**: Next.js App Router, database
  schema, authentication, application shell, and design system.
- **Milestone 02 — Chess Core & Stockfish Engine**: legal chess play with
  chess.js, a reusable chessboard and board controls, a browser-local Stockfish
  19 WebAssembly engine in a Web Worker, an interactive analysis workspace, and
  the game-review foundation.
- **Milestone 03 — Opening Library & Opening Traps**: a searchable opening
  encyclopedia built from curated guides and the maintained Lichess opening
  database, interactive variation explorer, personal repertoires, spaced-
  repetition opening practice, and a verified opening-trap library with Learn,
  Practice, and Defense training modes.
- **Milestone 04 — Chess Puzzle Academy**: a real-dataset puzzle academy using a
  validated 29,013-puzzle snapshot of the Lichess open puzzle database, with an
  incremental import pipeline, 21 tactical categories, an interactive trainer
  with forced opponent replies, Puzzle Rush and Survival modes, an Elo-style
  practice rating, mistake review, theme explorer, history, and recommendations.
- **Milestone 05 — Middlegame & Endgame Academy**: 34 structured middlegame
  lessons and 27 endgame lessons across five curriculum levels, annotated
  interactive examples, best-move exercises with candidate comparisons and
  Stockfish reference analysis, play-vs-Stockfish endgame drills with validated
  objectives, recommended learning paths, and persistent mastery/progress.
- **Milestone 06 — Checkmate Academy & Chess Style Training**: a structured
  checkmate pattern encyclopedia with verified move sequences and interactive
  boards, checkmate practice modes with mastery tracking, six chess style
  courses with annotated examples and Stockfish comparisons, and an optional
  style assessment that reports playing tendencies.
- **Milestone 07 — Multiplayer Chess & Friends**: private rooms with room codes
  and invite links, server-authoritative clocks and legal-move validation,
  real-time synchronisation, draw/resign/rematch flows, friends and invitations,
  spectator mode, and persistent game history with replay and PGN export.
- **Milestone 08 — Chessly AI Assistant**: a contextual OpenCode-backed chess
  tutor with a floating assistant, task-scoped context, persisted conversations,
  Stockfish-grounded game review, personalised coach recommendations, usage
  tracking, rate limits, and per-user AI controls. AI features are opt-in and
  off by default for new accounts and deployments.
- **Milestone 09 — Progress, Daily Streaks & Leaderboards**: a centralized
  activity-tracking service across every training module, timezone-aware daily
  streaks, configurable training XP, achievements with notifications, global
  leaderboards, public/private profiles, a database-backed dashboard, and
  responsive statistics charts.
- **Milestone 10 — Settings, UI Polish & Production Readiness**: account-level
  appearance and board/piece customization, gameplay/training/privacy/notification
  settings, in-app notification center, AI history privacy, data export and
  account deletion, deployment documentation, security review, and expanded
  automated tests.
- **Milestone 11 — Chesslyte Voice Coach & Audio Learning System**: one shared
  narrator for openings, puzzles, middlegame/endgame/checkmate lessons, chess
  styles, and game analysis, backed by a dedicated AI text-to-speech provider
  with cached audio, chess-aware notation pronunciation, context-aware guidance,
  and graceful browser speech fallback.
- **Practice & Bot Play**: a central practice hub with eight Stockfish-powered
  bots from 400 to 2800 Elo, side selection, takebacks, resign/rematch, move
  history, captured material, PGN copy, and links to every focused drill.

> Modules that are not implemented yet are labelled **Planned** or
> **In development** in the navigation and on their pages. Nothing in the app
> pretends to be finished before it is. All current product modules are
> available; AI assistant features are opt-in and off by default.

## Milestone 01 scope

- Next.js App Router + React + strict TypeScript + Tailwind CSS v4
- shadcn/ui component system with Lucide icons
- PostgreSQL + Prisma ORM (schema, migration, seed)
- Credentials authentication (email/username + password, Argon2id, database sessions)
- Landing, login, registration, dashboard, settings, and profile screens
- Responsive collapsible sidebar with a mobile navigation sheet
- Light and dark design tokens
- Reusable loading, error, empty, and form states
- Environment validation, linting, type checking, and unit tests

## Milestone 02 scope

- **Chess core** — rules delegated to `chess.js`; legal move generation, check,
  checkmate, stalemate, castling, en passant, promotion, draw detection
  (threefold repetition, fifty-move rule, insufficient material), move history,
  captured material, undo/redo, FEN and PGN import/export
- **Chessboard** — reusable `ChessBoard` and `ChessBoardView` components built on
  `react-chessboard` with drag-and-drop, click-to-move, legal-move validation,
  selected-move/legal-target/last-move/check highlighting, coordinates, board
  flip, reset, promotion selection, captured pieces, move history, and FEN/PGN
  import/export; works with mouse, touch, and keyboard-accessible controls
- **Reusable board controls and UI** — flip, reset, undo/redo, first/previous/
  next/last navigation, move history, captured pieces, position I/O sheet
- **Stockfish engine** — Stockfish 19 Lite single-threaded WebAssembly build
  loaded lazily in a Web Worker via a UCI client with initialization handshake,
  shutdown, worker lifecycle management, search depth and time limits,
  MultiPV candidate lines, best move, principal variations, mate detection,
  Skill Level strength control, live engine status, clean search cancellation,
  failure handling, loading/error states, and mobile-aware default settings
- **Analysis workspace** — `/analysis` page with a large interactive board,
  evaluation bar, move list and variations, engine information panel, best-move
  suggestions, candidate variations, analysis controls, position information,
  FEN/PGN import/export, variation stepping, and local Web Worker analysis
- **Game review foundation** — engine-comparison review of a line with best
  moves, inaccuracies, mistakes, blunders, missed opportunities, documented
  per-move accuracy, side summaries, configurable analysis settings, and
  built-in opening identification

## Milestone 03 scope

- **Opening library** — 23 curated opening families covering every required
  opening (Italian Game, Ruy Lopez, Scotch Game, Vienna Game, King's Gambit,
  Queen's Gambit, London System, English Opening, Réti Opening, Catalan
  Opening, Sicilian Defense, French Defense, Caro-Kann Defense, Scandinavian
  Defense, Pirc Defense, King's Indian Defense, Nimzo-Indian Defense,
  Grünfeld Defense, Slav Defense, Semi-Slav Defense, Dutch Defense, Modern
  Defense, Alekhine's Defense) plus 112 additional Lichess reference families
  (3,865 reference variations) imported into PostgreSQL
- **Search and filters** — search by name, family, ECO code and idea; filter by
  opening family, ECO code, White/Black side, difficulty, playing style, and
  progress; sort by popularity, name, ECO, family, or number of lines
- **Opening detail pages** — description, sourced historical context, main
  line, important variations, interactive board, move-by-move explanations,
  strategic plans, typical pawn structures, tactical motifs, strengths,
  weaknesses, common mistakes, recommended skill level, source attribution,
  favorites, and completion tracking; branching variations and free board
  exploration are supported by a variation tree
- **Variation explorer** — a dedicated searchable browser for every Lichess
  reference line with an interactive board, move-by-move position labels, and
  ECO/family/side filters
- **Opening practice** — train personal repertoires or curated openings as
  White or Black; the app auto-plays the opponent's moves and expects the user's
  next move; includes hints, incorrect-move feedback, solution reveal, repeated
  practice, mastery levels 0–5, and a documented spaced-repetition schedule
- **Personal repertoire** — create White/Black repertoires, save a variation or
  custom continuation from any opening board, paste custom SAN/PGN lines with
  optional starting FEN, link lines to openings, and manage/delete lines
- **Opening traps** — 13 verified practical traps including Fried Liver Attack,
  Legal's Mate, Blackburne Shilling Gambit, Englund Gambit Trap, Stafford
  Gambit traps (Bg5 and 5.e5 lines), Fishing Pole Trap, Noah's Ark Trap,
  Elephant Trap, Halosar Trap, Siberian Trap, Lasker Trap, and Magnus Smith
  Trap; every trap stores its associated opening, starting FEN, exact PGN,
  critical mistake, tactical punishment, explanation, defensive continuation,
  per-move explanations, difficulty, and source attribution
- **Trap training modes** — Learn mode (animated/step-through demonstration
  with tactical highlight), Practice mode (find the punishment from the
  critical position with feedback), and Defense mode (play the defending side
  and try to avoid the trap); progress persists per mode
- **Content pipeline** — curated JSON and trap definitions live under
  `content/` together with the vendored Lichess TSV dataset; `npm run
  content:import` (also invoked by `db:seed`) validates every line with
  chess.js and upserts opening metadata, variations, traps, and source
  attribution into PostgreSQL. Nothing is hardcoded into frontend components.
- **Database** — new models and fields for opening metadata, variation
  source/annotation data, favorites/completion (`OpeningProgress`),
  repertoires (`OpeningRepertoire`, `RepertoireItem`), practice mastery/spaced
  repetition (`OpeningPracticeProgress`), and trap training progress
  (`TrapProgress`)
- **Verification** — tests validate every curated variation, all 3,865 Lichess
  lines, every trap line and defensive continuation with chess.js, and use the
  bundled Stockfish 19 Lite engine to confirm mating traps and that each trap's
  final position favours the trap side while the defensive line stays playable

## Milestone 04 scope

- **Real puzzle data** — `content/puzzles/lichess-puzzles.csv.zst` is a
  validated 29,013-puzzle snapshot sampled from the official
  [Lichess open puzzle database](https://database.lichess.org/#puzzles) (CC0 1.0
  Universal). It contains 29,013 unique real puzzles across all 21 tactical
  categories, including daily puzzles and rare themes. The source URL, full
  archive SHA-256, sampling criteria, attribution, and import notes are
  documented in [`content/puzzles/README.md`](./content/puzzles/README.md).
  Positions are never randomly generated or labelled as real puzzles.
- **Import pipeline** — `npm run puzzles:import` streams either a local CSV or
  `.zst` archive (or downloads the full Lichess dataset with `--download`),
  parses records, validates every FEN with chess.js, replays and validates
  every solution UCI line, maps themes to multiple categories, derives
  difficulty, stores attribution/licensing metadata, and inserts incrementally
  in batches with duplicate protection. It supports `--file`, `--download`,
  `--limit`, `--offset`, `--min-rating`, `--max-rating`, and other options;
  `npm run db:seed` also imports the vendored subset.
- **Puzzle categories** — 21 categories: mate in 1, mate in 2, mate in 3,
  mate in 4+, forks, pins, skewers, discovered attacks, double attacks,
  deflection, decoy, clearance, zwischenzug, back-rank tactics, hanging pieces,
  trapped pieces, promotion tactics, sacrifices, defensive tactics, endgame
  tactics, and advanced combinations. Puzzles can carry multiple themes.
- **Puzzle trainer** — large interactive board, objective, side to move,
  difficulty, puzzle rating, timer, hint, give-up/solution reveal, solution
  explanation, success/failure feedback, next/restart/previous navigation,
  keyboard shortcuts (H hint, R restart, N/→ next, ← previous), mobile-friendly
  controls, and source attribution. The opponent's forced replies play
  automatically; multi-move solutions and optional accepted alternative lines
  are validated server-side against the stored solution.
- **Training modes** — Rated, Casual, Daily Challenge, theme-specific practice,
  Custom sessions (theme, difficulty, rating range, session length),
  Previously solved review, Mistake review, Recommended, Puzzle Rush
  (3 minutes / 3 lives with real timed scoring and auto-advance), and Survival
  (one life, no clock). Rush and Survival sessions are persisted with duration,
  score, attempted, solved, and best streak.
- **Puzzle rating** — an Elo-style Chesslyte practice rating (initial 1200,
  bounded 400–3000). Expected score `E = 1 / (1 + 10^((puzzleRating −
  userRating) / 400))`; solved = 1, failed = 0; K is 40 for the first 30 rated
  attempts, 32 through 100, and 24 thereafter; change is rounded and moves at
  least 1 point in the appropriate direction. Only the **first rated attempt
  per puzzle** changes the rating; replays and casual/Rush/Survival/theme/
  daily/custom/review attempts are recorded unrated. Client attempt tokens are
  unique and recorded idempotently so duplicate submissions cannot inflate
  statistics. Accuracy, attempts, solve time, and rating history are tracked,
  and the UI clearly states this is not an official FIDE, national, Lichess, or
  Chess.com rating. The method is exported as `PUZZLE_RATING_METHOD` and shown
  on the rating page.
- **Recommendations and progress** — recommendations combine the current
  practice rating, previously missed puzzles, weakest themes (low accuracy with
  enough attempts), and the user's difficulty preference, while avoiding
  already-solved puzzles. The dashboard, theme explorer, history, rating graph,
  and mistake review pages report solved counts, accuracy, average solve time,
  current/peak rating, theme strengths/weaknesses, daily activity, per-mode
  filters, and recorded sessions.
- **Database** — new `PuzzleMode` enum, extended `Puzzle`, `PuzzleAttempt`,
  `UserStatistics`, and `UserSettings`, plus `PuzzleProgress`,
  `PuzzleRatingHistory`, and `PuzzleSession`
- **Verification** — `tests/puzzles.test.ts` and
  `tests/puzzle-attempts.test.ts` cover the dataset, validation, categories,
  rating formula, solution/alternative-line logic, incremental deduplication,
  and attempt idempotency

## Milestone 05 scope

- **Structured lesson library** — `content/academy/middlegame.json` contains 34
  lessons covering all 15 positional fundamentals, 13 strategic concepts, and 6
  tactical concepts. `content/academy/endgame.json` contains 27 lessons covering
  all 8 king-and-pawn topics, 6 rook endgames, 5 minor-piece endgames, 4 queen
  endgames, and the 4 fundamental checkmates. Every lesson has a title, level,
  category, summary, learning objective, explanation, annotated example line,
  at least two common mistakes, a practical exercise, and source/attribution
  metadata. Content is stored in JSON and imported into PostgreSQL; lesson text
  is not hardcoded in frontend components.
- **Curriculum and learning paths** — all five levels (Beginner, Intermediate,
  Advanced, Expert, Master) are represented in both tracks. Four recommended
  paths (Middlegame Foundations, Strategic & Tactical Mastery, Endgame
  Essentials, and Rook, Minor & Queen Endings) cover every lesson, and the
  library supports search plus level, category, and progress filters.
- **Validated content import** — `npm run content:import` (also invoked by
  `npm run db:seed`) validates every lesson with Zod and chess.js before
  importing: FENs, every example move, one aligned annotation per ply, best-move
  accepted/candidate legality, engine-drill objective metadata, and declared
  curriculum slugs/categories. The import is idempotent and stores source name,
  URL, license, notes, and retrieval timestamp.
- **Interactive lessons** — each lesson detail page combines an objective,
  explanation, interactive annotated board (play/pause, step forward/backward,
  jump to any move, flip, reset, move history), common mistakes, exercise
  preview, source attribution, lesson completion control, and previous/next
  lesson navigation.
- **Middlegame exercises and playground** — best-move exercises ask for the
  move that fits the lesson's strategic or tactical criteria. The server
  authoritatively replays the submitted UCI move, checks it against accepted
  moves, and returns feedback with the full candidate comparison and plan.
  Students get hints, a timer, confirmed candidate explanations, optional
  Stockfish reference analysis, and can retry to build mastery. The practice hub
  also provides an open-ended playground to play any study position against
  Stockfish with live evaluation, engine lines, adjustable strength, and move
  history.
- **Endgame drills** — every endgame lesson includes a play-vs-Stockfish drill
  with a concrete objective (`CHECKMATE`, `WIN`, `PROMOTION`, `DRAW`, `SURVIVE`,
  or `PRACTICE`, with `targetPlies` where relevant) and a validated starting
  position. Stockfish moves automatically for the opponent (including when the
  opponent moves first), the board stays responsive while analysis runs in a
  Web Worker, and engine failures show a retry state. Users can adjust opponent
  skill, reveal hints and technique notes, restart, flip the board, retry freely,
  and review live analysis. Achieved objectives and failed attempts are validated
  server-side by replaying the complete move list; objective completion is
  checked after each move and the result is recorded idempotently.
- **Mastery and progress** — mastery grows from 0 to 5: each successful exercise
  or drill completion adds one point, while failed attempts are recorded for
  accuracy but never increase mastery. Best time is tracked from successful
  attempts. Lesson completion also updates profile lesson counts and daily
  activity, with manual completion toggles adjusted on undo. `/learn/progress`
  summarizes completion, mastery, accuracy, attempts, category/path progress,
  and recent practice. Mastery is explicitly a study-progress indicator, not an
  over-the-board or online chess rating.
- **Verification** — `tests/academy-content.test.ts` checks complete topic and
  path coverage, level coverage, placeholder rejection, parser rejection cases,
  objective evaluation, and mastery/accuracy math; `tests/academy-attempts.test.ts`
  covers idempotent attempts, token mismatch, completion stats, and mastery
  behavior; `tests/academy-stockfish.test.ts` runs Stockfish 19 to verify each
  endgame drill position is active and its expected objective conditions match
  the engine evaluation for the learner's side.

## Milestone 09 scope

- **Centralized activity tracking** — `src/server/progress/activity.ts` records
  activity events from puzzles, Puzzle Rush/Survival, opening practice, opening
  traps, middlegame/endgame/checkmate/style exercises, multiplayer games, and
  game analysis inside the same transaction as the originating action. Each
  event stores the module, type, result, timestamp, local date, duration, XP,
  qualification, and source identifiers.
- **Streaks and XP** — streaks are computed from qualified activity days using
  the user's IANA timezone, persisted in `StreakHistory` and `UserStatistics`,
  and resistant to duplicate/back-dated client submissions. XP is awarded from
  configurable rules with per-activity deduplication keys and kept separate
  from chess ratings.
- **Achievements and notifications** — the active achievement catalog includes
  first puzzle, 10/100 puzzles, tactical thinker, 7/30-day streaks, opening
  explorer, endgame specialist, checkmate hunter, consistent learner, and first
  multiplayer win. Unlocks award bonus XP and create notifications.
- **Leaderboards** — global boards for daily/weekly/monthly/total XP, current
  streak, puzzles solved, puzzle rating, training time, and multiplayer wins,
  with username search, pagination, and current-user ranking. Puzzle rating is
  isolated from other ratings.
- **Profiles, dashboard and charts** — public/private profiles respect visibility
  settings and show real progress, achievements, and activity; the dashboard and
  `/progress` page include real weekly activity, training distribution, module
  completion, and puzzle accuracy charts.

## Milestone 10 scope

- **Appearance and board customization** — account-persisted light/dark/system
  theme, eight board themes (Classic green, Brown, Blue, Purple, Gray, Wood,
  Tournament, Minimal), four piece sets (Classic, Modern, Minimal, Wood), and a
  live preview before saving.
- **Gameplay and training preferences** — legal move indicators, last-move and
  check highlighting, coordinates, move sounds, animation speed, auto-queen,
  resign/draw confirmations, board orientation, default time control, default
  engine strength, default puzzle/lesson difficulty, preferred training
  categories, timezone, AI enablement, and explanation level. Settings are
  applied through the preferences provider and server queries.
- **Account, privacy and notifications** — username change, password change,
  avatar URL, profile/game visibility, friend-request and online-status privacy,
  AI history privacy, JSON data export, confirmed account deletion, and an
  in-app notification center with per-category preferences for friend requests,
  game invitations, rematches, achievements, training milestones, and daily
  reminders.
- **Production readiness** — environment variable documentation, deployment and
  backup notes, security headers, server-side validation on every settings and
  account action, rate-limited AI calls, and expanded unit/integration tests.

## Milestone 11 scope

- **One shared Voice Coach system** — `src/modules/voice-coach/` holds the
  narration types, chess notation pronunciation, and context-aware narration
  builders; `VoiceCoachProvider` in `src/components/voice/` is the single
  client runtime mounted once in the authenticated shell. Every learning module
  uses the same narration pipeline instead of separate audio implementations.
- **Dedicated AI text-to-speech (Option B)** — narration is synthesised by an
  OpenAI-compatible `/audio/speech` provider (OpenCode Console by default,
  configurable through `VOICE_TTS_BASE_URL`/`VOICE_TTS_MODEL`/`VOICE_TTS_VOICE`),
  with a consistent Chesslyte coach voice, delivery instructions, audio
  caching, per-user rate limits, daily character limits, and usage tracking.
  If the provider is not configured or rejects a request, Chesslyte falls back
  to the browser's `SpeechSynthesis` API so narration stays available.
- **Chess-aware speech** — SAN moves are spoken naturally (`Nf3` → “Knight to
  F3”, `exd5` → “E pawn takes D5”, `O-O` → “Castle kingside”, `Qg7#` → “Queen
  to G7, checkmate”), while board squares mentioned in prose stay coordinates.
- **Context-aware Narration Manager** — each cue is tagged with a context:
  *Studying* (Training explains the demonstrated move), *Practising* (Practice
  guides without revealing the expected move), *Solving* (Mastery, puzzles, and
  exercises read instructions and feedback without giving away the solution),
  and *Reviewing* (game review explains blunders, missed opportunities, and best
  moves).
- **Modal behaviours** — Next stops the previous narration and reads the new
  step; Previous narrates that step again; muting stops speech immediately;
  puzzles read instructions before the first move and give brief spoken
  feedback; rapid navigation interrupts older speech; Mastery mode never speaks
  move notation, annotations, titles, or hints before completion; auto-play
  waits for narration to finish; and nothing autoplays while the global voice
  preference is disabled.
- **Audio controls** — a compact control near lesson titles/instruction panels
  provides mute/unmute, play/pause, replay, playback speed (0.75×–1.5×), and
  coach voice selection when the provider exposes voices, linking to the
  dedicated `/settings/voice` page. Preferences persist per account
  (`UserSettings.voiceEnabled`, `voiceId`, `voiceSpeed`) and are off by default.
- **Audio cache and usage** — `VoiceAudioClip` stores content-addressed clips
  (model + voice + format + instructions + text) so repeated lesson narration
  never pays twice; `VoiceUsageEvent` records provider synthesis attempts for
  rate limiting and diagnostics; account export includes voice usage history.

## Practice & bot play

- **Practice hub** (`/learn/practice`) — a bot roster rated from 400 to 2800
  Elo, a White/Black/Random side selector, and a "Train a specific skill" grid
  that links to puzzle training, Puzzle Rush, opening practice, middlegame
  drills, endgame drills, checkmate practice, opening traps, and game analysis.
- **Bot strength** — every bot maps an estimated Elo to Stockfish settings:
  `Pawn Pip` (400), `Knight Nibbles` (700), and `Bishop Bea` (1000) search
  shallowly and sometimes pick a random legal move; `Club Carl` (1300) through
  `Engine Titan` (2800) use Stockfish's `UCI_LimitStrength`/`UCI_Elo` cap with
  increasing depth and thinking time. Compact devices cap depth and search time
  so bots stay responsive on phones. Estimated ratings are approximate.
- **Bot game workspace** — full-bleed board using the user's board theme, piece
  set, orientation, legal-move, highlight, sound, animation, and auto-queen
  preferences; turn/status strip with a game clock; move history, captured
  material and material count; take back the player's move and the bot's reply;
  resign with the account's confirmation preference; rematch (sides swap),
  restart, new opponent, and copy-PGN; an accessible result overlay on the
  board. Bot games run entirely in the browser through the bundled Stockfish
  worker and are casual: they do not change ratings, XP, or leaderboards.
- **Engine support** — `EngineAnalyzeOptions` now accepts `limitStrength` and
  `elo`; the UCI client applies `UCI_LimitStrength` and clamps `UCI_Elo` to the
  engine's advertised range before each bot search and resets limiting for
  regular analysis searches.
- **AI defaults** — the AI assistant, floating assistant, and AI game-review
  explanations are off by default: `AI_ASSISTANT_ENABLED` must be explicitly
  `"true"`, `AiSettings.enabled` and `showFloatingAssistant` default to `false`
  in the database and in `DEFAULT_AI_SETTINGS`, and every AI screen explains how
  to opt in. Chess features never depend on AI.
- **Premoves** — while the bot is thinking, the board previews a virtual
  position where your queued premoves (as if the bot passed) are applied, and
  you pick the next move from that position. When the bot moves, the first
  premove is played automatically if it is still legal; otherwise the queue is
  discarded with a notice. Three modes are available in Settings → Preferences
  and in the game's actions panel: **Off**, **One move** (a single premove), and
  **Multimove** (chain up to five premoves, validated one turn at a time).
  Queued premoves are shown as arrows and in the status strip, can be cleared
  at any time, and are discarded on take back, resign, or game over. Promoting
  premoves use the auto-queen preference or the promotion picker; king-capture
  pseudo-moves from check positions are filtered out of candidate lists.

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, React 19) |
| Language | TypeScript 6 (strict mode) |
| Styling | Tailwind CSS v4, shadcn/ui (Radix primitives), Lucide icons |
| Fonts | Geist (local font via `geist/font/sans`) |
| Database | PostgreSQL 18 + Prisma ORM 7 (`prisma-client` generator, `@prisma/adapter-pg`) |
| Auth | Auth.js-style credentials with an in-house, database-backed session layer and Argon2id hashing (`@node-rs/argon2`) |
| Validation | Zod 4 |
| Data fetching | React Query provider (ready for client-side data needs) + Server Components / Server Actions |
| Theming | `next-themes` (light / dark / system) |
| Chess rules | `chess.js` 1.4 |
| Chessboard | `react-chessboard` 5 (Drag & Drop Kit, touch + pointer support) |
| Engine | Stockfish 19 Lite WASM (`stockfish.js` v19.0.2), UCI over a dedicated Web Worker, bundled under `public/engine/` |
| Voice Coach | Dedicated OpenAI-compatible AI speech endpoint (OpenCode Console by default) with database-backed audio cache and browser `SpeechSynthesis` fallback |
| Tests | Vitest |
| Lint | ESLint 10 + `eslint-config-next` |

## Getting started

### Prerequisites

- Node.js 20.19+ (developed on Node 24)
- PostgreSQL running locally (or any PostgreSQL connection string)
- npm

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Then update `DATABASE_URL` to point at your PostgreSQL instance. Any
PostgreSQL connection string works — a local server or a hosted one such as
Neon:

```env
DATABASE_URL="postgresql://chesslyte:chesslyte@localhost:5432/chesslyte?schema=public"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
SEED_DEMO_USER="false"
```

If you need to create the local role and database:

```sql
CREATE ROLE chesslyte LOGIN PASSWORD 'chesslyte' CREATEDB;
CREATE DATABASE chesslyte OWNER chesslyte;
```

`CREATEDB` (or an existing shadow database) is needed for `prisma migrate dev`.
Hosted databases work with `npm run db:deploy` (or `npm run db:migrate`) and
`npm run db:seed` as well. The Prisma client in `src/server/db/client.ts` is
configured with conservative pool, keep-alive, and TCP connection settings so
remote endpoints with several DNS records connect reliably.

### 3. Prepare the database

```bash
npm run db:generate   # generate the Prisma client into src/generated/prisma
npm run db:migrate    # apply migrations (creates prisma/migrations on first run)
npm run db:seed       # seed achievements, import opening/trap/academy content and the vendored puzzle subset, optional demo user
npm run content:import  # re-import openings, traps, and academy lessons without reseeding users
npm run puzzles:import  # import the vendored Lichess puzzle subset (or another CSV/.zst file)
```

`npm run puzzles:import` accepts the vendored `content/puzzles/lichess-puzzles.csv.zst`
by default. Pass `--file <path>` to import another Lichess-format CSV/Zstandard
file, or `--download` to fetch the full Lichess puzzle database (several
hundred MB compressed) before importing. See [`content/puzzles/README.md`](./content/puzzles/README.md)
for options and licensing details.

Set `SEED_DEMO_USER="true"` in `.env` before seeding to create the local demo
account:

- Identifier: `demo@chesslyte.app` or `demo`
- Password: `chesslyte-demo-2026`

Never enable the demo seed in production.

### 4. Run the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run postinstall` | Generate the Prisma client after installing dependencies |
| `npm run build` | Generate Prisma client and create a production build |
| `npm run vercel-build` | Build command used by Vercel (`prisma generate && next build`) |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm test` | Run Vitest unit tests |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:migrate` | Create and apply a development migration |
| `npm run db:deploy` | Apply committed migrations (production) |
| `npm run db:seed` | Seed achievements, import opening/trap/academy content and the vendored puzzle subset, and optionally create the demo user |
| `npm run content:import` | Validate and import curated openings, Lichess reference data, traps, and middlegame/endgame academy lessons |
| `npm run puzzles:import` | Validate and incrementally import the vendored Lichess puzzle subset (or `--file` / `--download` source) |
| `npm run db:studio` | Open Prisma Studio |
| `npm run db:reset` | Reset the database and reseed |

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string. Validated at startup in `src/lib/env.ts`. |
| `NEXT_PUBLIC_APP_URL` | No | Public base URL, used for metadata and secure-cookie detection. Falls back to the Vercel deployment URL on Vercel, otherwise `http://localhost:3000`. |
| `SEED_DEMO_USER` | No | Development only. `"true"` makes `db:seed` create the demo account. |
| `OPENCODE_API_KEY` | No | Server-only OpenCode Console API key (Bearer `oc_sk_…`). AI stays off unless `AI_ASSISTANT_ENABLED="true"` is also set; chess features continue to work. |
| `OPENCODE_BASE_URL` | No | Server-only OpenCode inference base URL. Defaults to `https://opencode.ai/inference`; requests use `/openai/v1/chat/completions`. |
| `OPENCODE_MODEL` | No | Model identifier. Defaults to `gpt-5.4-mini`. |
| `OPENCODE_TIMEOUT_MS` | No | Server-side AI request timeout in milliseconds (default 30000, clamped 3000–120000). |
| `AI_ASSISTANT_ENABLED` | No | AI features are **off by default**. Set to `"true"` to enable the assistant, AI game review, and floating assistant globally (requires `OPENCODE_API_KEY`). |
| `AI_RATE_LIMIT_PER_MINUTE` | No | Per-user AI request limit per minute (default 12). |
| `AI_RATE_LIMIT_PER_DAY` | No | Per-user AI request limit per 24 hours (default 120). |
| `VOICE_TTS_ENABLED` | No | Global Voice Coach switch (default `"true"`). Set to `"false"` to disable AI speech on the server; browser fallback can still narrate if enabled. |
| `VOICE_TTS_API_KEY` | No | Server-only API key for the dedicated speech endpoint. Defaults to `OPENCODE_API_KEY`. Without a key, Voice Coach uses the browser speech fallback. |
| `VOICE_TTS_BASE_URL` | No | OpenAI-compatible base URL. Defaults to `OPENCODE_BASE_URL` (`https://opencode.ai/inference`); the endpoint used is `/openai/v1/audio/speech` (or `/audio/speech` when the base already ends in `/v1`). |
| `VOICE_TTS_MODEL` | No | Speech model ID (default `grok-voice-tts-1.0`; other documented OpenCode speech models include `kokoro-82m`, `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`, `voxtral-tts-3`, `sonic-3`). The workspace must have model access enabled. |
| `VOICE_TTS_VOICE` | No | Default provider voice ID (default `eve` for `grok-voice-tts-1.0`; `af_heart` for `kokoro-82m`, `Kore` for Gemini TTS, etc.). |
| `VOICE_TTS_VOICES` | No | Optional JSON array (or `id:Label:Description,id:Label` list) overriding the built-in voice presets shown in settings. |
| `VOICE_TTS_FORMAT` | No | Audio format: `mp3` (default), `wav`, `opus`, `aac`, or `flac`. Must be supported by the chosen model. |
| `VOICE_TTS_INSTRUCTIONS` | No | Delivery guidance sent with each synthesis request (ignored by providers that do not support it). Defaults to a calm Chesslyte coach persona. |
| `VOICE_TTS_PROVIDER_LABEL` | No | Display name for the speech provider in settings (defaults to `OpenCode Speech` for opencode.ai and `AI speech` otherwise). |
| `VOICE_TTS_TIMEOUT_MS` | No | Server-side speech request timeout in milliseconds (default 20000, clamped 3000–60000). |
| `VOICE_BROWSER_FALLBACK` | No | When `"true"` (default), use the browser `SpeechSynthesis` API if the AI provider is unavailable or rejects a request. Set to `"false"` to require AI speech only. |
| `VOICE_MAX_CHARS` | No | Maximum narration characters per synthesised clip (default 900, clamped 200–2000). Longer text is trimmed at a sentence boundary. |
| `VOICE_RATE_LIMIT_PER_MINUTE` | No | Per-user AI speech synthesis requests per minute (default 60; cache hits are free and not counted). |
| `VOICE_RATE_LIMIT_PER_DAY` | No | Per-user AI speech synthesis requests per 24 hours (default 600). |
| `VOICE_DAILY_CHAR_LIMIT` | No | Per-user daily character budget for provider synthesis (default 60000). |
| `VOICE_TTS_CACHE_MAX_CLIPS` | No | Maximum cached `VoiceAudioClip` rows retained; the least recently used clips are pruned after new synthesis (default 1000). |

Missing or malformed variables fail fast with a clear error message. AI
credentials are read on the server only and are never sent to the browser. AI
assistant features are opt-in: they stay off for new accounts and globally until
`AI_ASSISTANT_ENABLED="true"` is set and a user turns AI on in settings. Voice
Coach narration is also off per user by default and is turned on from
`/settings/voice`; the AI speech provider defaults to the OpenCode Console
speech endpoint using `OPENCODE_API_KEY`, and falls back to the browser's
`SpeechSynthesis` API when the provider is not configured or rejects a request.
Speech models on OpenCode Console are pay-as-you-go and must be enabled for the
workspace (see Console rules); configure `VOICE_TTS_MODEL`,
`VOICE_TTS_VOICE`, and `VOICE_TTS_BASE_URL` to use another speech model or
OpenAI-compatible endpoint.

## Deploying to Vercel

The project is set up for zero-configuration Vercel deployments:

1. Push the repository to GitHub and import it in Vercel. The **Next.js**
   framework preset is detected automatically; no custom build or output
   settings are required.
2. Add environment variables in **Project Settings → Environment Variables**
   for Production (and Preview if desired):
   - `DATABASE_URL` — a hosted PostgreSQL connection string (for example Neon
     from the Vercel Marketplace; prefer the pooled connection string for
     serverless functions). A local database is not reachable from Vercel.
   - `NEXT_PUBLIC_APP_URL` — optional; set it to your production URL such as
     `https://chesslyte.vercel.app` if you use a custom domain or want metadata
     to use it. When omitted, Vercel's `VERCEL_PROJECT_PRODUCTION_URL` /
     `VERCEL_URL` are used automatically.
   - Do **not** set `SEED_DEMO_USER` in production.
3. Apply the database schema to the hosted database from your machine (or CI)
   before the first deploy:

   ```bash
   DATABASE_URL="postgresql://..." npm run db:deploy
   DATABASE_URL="postgresql://..." npm run db:seed   # achievements + opening/trap/academy content + vendored puzzles
   # or, after an existing seed, refresh content without resetting users:
   DATABASE_URL="postgresql://..." npm run content:import
   ```

   The Puzzle Academy and the Middlegame/Endgame Academies need their migrations
   (`npm run db:deploy`) and content rows (`npm run puzzles:import` /
   `npm run content:import`, or a full `npm run db:seed`) in the hosted database
   before deploying. Without those rows, pages render honest empty states with
   the import instruction instead of fabricated content; apply both deliberately
   before relying on the deployed `/puzzles`, `/learn/middlegame`,
   `/learn/endgames`, and `/learn/progress` routes. The Milestone 05 migration
   adds the `CurriculumLevel` enum, academy lesson fields, `LessonProgress`
   mastery/attempt fields, `AcademyPracticeAttempt`, and preserves the manual
   puzzle GIN indexes added in Milestone 04.

4. Deploy. Vercel runs `npm install` (the `postinstall` script generates the
   Prisma client) and the `vercel-build` script (`prisma generate && next build`).

Deployment notes:

- Prisma 7 runs through `@prisma/adapter-pg` and Prisma's Wasm query compiler,
  so no native query-engine binary needs to be bundled. `@node-rs/argon2` and
  `pg` are supported by Vercel's Node.js runtime and are automatically kept
  external by Next.js.
- Database migrations are intentionally **not** part of the Vercel build
  command. Run `npm run db:deploy` as a deliberate step so a failed build can
  never leave production on a half-applied schema.
- All routes use the Node.js runtime (no Edge middleware), and sessions set
  `Secure` cookies when served over HTTPS (detected via `NEXT_PUBLIC_APP_URL`
  or the `x-forwarded-proto` header added by Vercel).
- `GET /api/health` checks database connectivity and is suitable for uptime
  monitoring after deployment.
- **Backups:** enable point-in-time recovery / automated backups on the hosted
  PostgreSQL provider (Neon branches or snapshots are suitable). Before applying
  migrations to production, take a snapshot or verify recent backups; never rely
  on the development database as a backup.
- **Migrations:** run `npm run db:deploy` as a deliberate release step before
  deploying the new build. The Milestone 09/10 migrations add activity events,
  streaks, notifications, achievement catalog updates, and the expanded settings
  fields/board themes/piece sets.
- **Logging and monitoring:** server actions and AI/multiplayer services log
  failures to the server console (Vercel Functions logs or your log drain).
  `GET /api/health` is a lightweight uptime probe; add your preferred error
  monitoring integration point (for example Sentry) to the server logger/error
  boundary if required. AI credentials remain server-side and are never sent to
  the browser.
- **Milestone 09/10 schema:** `npm run db:deploy` applies the progress,
  leaderboard, notification, settings, and activity-index migrations. The seed
  script synchronizes the active achievement catalog (including updated
  descriptions and deactivation of retired achievements); existing deployments
  can also re-run `npm run db:seed` or `npm run content:import` safely.
- **Milestone 11 schema and voice provider:** `npm run db:deploy` also applies
  the Voice Coach migration, which adds `UserSettings.voiceEnabled`,
  `voiceId`, and `voiceSpeed` plus the `VoiceAudioClip` cache and
  `VoiceUsageEvent` tables. Cached clips are stored in PostgreSQL and pruned to
  `VOICE_TTS_CACHE_MAX_CLIPS`; no audio files are written to local disk, so the
  cache works on serverless platforms. Add `VOICE_TTS_*` variables to Vercel
  only if you want to override the defaults; without them the browser speech
  fallback keeps the Voice Coach usable.
- **Production build check:** run `npm run typecheck`, `npm run lint`, `npm test`
  and `npm run build` before deploying. `npm run start` serves the production
  build locally for smoke testing.

### External services and credentials

| Service | Required for | Credentials / configuration |
| --- | --- | --- |
| PostgreSQL database (local or hosted Neon) | Every authenticated feature and all progress, leaderboards, games, notifications, and settings persistence | `DATABASE_URL`. Hosted Neon is optional; any PostgreSQL 15+ instance works. Back up the database independently of the app. |
| OpenCode Console API | AI assistant chat, grounded game-review explanations, and coach question answering. AI is off by default and only enabled when `AI_ASSISTANT_ENABLED="true"` and a user turns AI on in settings. | `OPENCODE_API_KEY` (server-only), optional `OPENCODE_BASE_URL` and `OPENCODE_MODEL`. If credentials are absent, AI is disabled, or the API is down, every non-AI feature remains available and AI screens explain that the assistant is not configured. |
| AI speech provider (OpenCode Console speech models or any OpenAI-compatible TTS endpoint) | Voice Coach narration: natural coach speech for lessons, puzzles, drills, and game analysis. Voice narration is off per user by default. Without credentials or speech model access, Chesslyte falls back to the browser's built-in speech synthesis. | `VOICE_TTS_API_KEY` (defaults to `OPENCODE_API_KEY`), optional `VOICE_TTS_BASE_URL`, `VOICE_TTS_MODEL`, `VOICE_TTS_VOICE`. Speech models on OpenCode Console are pay-as-you-go; enable the chosen speech model in the workspace Console rules. |
| Deployment platform (e.g. Vercel) | HTTPS hosting and public URL metadata | `NEXT_PUBLIC_APP_URL` recommended for production. No other external service accounts are required. |

Multiplayer networking runs through the application's own authenticated HTTP/SSE
routes, so no third-party realtime service or additional credentials are
required beyond the deployed app URL and database. Stockfish 19 Lite is vendored
client-side in `public/engine/` and does not require an external engine service.

## Project structure

```text
content/
  openings/curated/    Curated opening guides (JSON, validated before import)
  openings/lichess/    Vendored Lichess chess-openings TSV data (CC0) + README
  puzzles/             Validated 29,013-puzzle Lichess subset (CC0) + README
  traps/               Verified trap definitions (JSON)
prisma/
  schema.prisma        Database schema (models, enums, indexes)
  migrations/          Committed SQL migrations
  seed.ts              Achievement seed + optional demo account
src/
  app/
    (auth)/            Login and registration (guest-only layout)
    (app)/             Authenticated shell: dashboard, learn, play, profile, settings
    api/health/        Database-backed health check
    layout.tsx         Root layout: fonts, providers, toaster, metadata
    error.tsx, not-found.tsx, global-error.tsx
  components/
    ui/                shadcn/ui primitives
    layout/            Sidebar, header, mobile sheet, theme toggle, user menu
    auth/              Login and registration forms
    dashboard/         Dashboard widgets
    settings/          Settings navigation and forms
    shared/            Brand, page header, states, form helpers
    chess/             Reusable chessboard, board controls, move history,
                       captured pieces, position I/O, board themes
    analysis/          Analysis workspace, evaluation bar, engine panel,
                       analysis controls, position info, game review panel
    openings/          Opening library, board/variation explorer, detail view,
                       repertoire manager, opening practice
    traps/             Trap library, trap detail, Learn/Practice/Defense trainer
    puzzles/           Puzzle dashboard, trainer, Rush/Survival, theme explorer,
                       mistake review, history, rating graph, custom session form
    voice/             Shared Voice Coach provider, narration hook, audio
                       controls, and voice settings form
    providers/         Theme and React Query providers
  data/                Static seed/reference data
  hooks/               Reusable client hooks
  lib/                 Env, navigation config, formatting, redirect safety, utils
  modules/             Business-logic boundaries per product module
  server/
    actions/           Server actions (auth, settings, openings, traps, puzzles)
    auth/              Password hashing, session management, token helpers
    content/           Content and puzzle loading/import pipelines
    db/                Prisma client and server-side queries
    puzzles/           Transactional puzzle attempt recording, idempotency, rating
    voice/             Voice Coach config, AI TTS provider, audio cache, rate
                       limits, settings, and synthesis service
    validation/        Zod schemas and error mapping
  types/               Shared application types
public/engine/         Bundled Stockfish 19 Lite WASM JS/WASM, bootstrap worker,
                       GPL license, provenance/checksum notes
scripts/               CLI scripts (content import, puzzle import)
tests/                 Vitest unit and engine integration tests
```

### Module architecture

Every product area has a boundary module under `src/modules/` that exports its
definition (name, summary, honest status, planned capabilities) and will hold
its domain logic in later milestones:

`auth`, `dashboard`, `chess` (chess core), `engine`, `openings`, `traps`,
`middlegame`, `endgame`, `checkmate-patterns`, `chess-styles`, `practice`,
`puzzles`, `multiplayer`, `analysis`, `ai-assistant`, `progress`,
`leaderboards`, `settings`, `voice-coach`.

The Voice Coach module owns the shared narration system: `types.ts`
(settings, provider config, contexts, speeds), `notation.ts` (SAN → spoken
chess language), `narration.ts` (context-aware cues for learning sessions,
puzzles, drills, styles, and game review), and `module.ts` (registry entry).
Server-side synthesis lives in `src/server/voice/` (config, OpenAI-compatible
provider, database cache, rate limits, settings, service) behind the
authenticated `POST /api/voice/speech` route, and the client runtime lives in
`src/components/voice/` (`VoiceCoachProvider`, `useVoiceNarration`,
`VoiceCoachControl`, and the settings form).

`src/modules/registry.ts` is the single source of truth for module status and
is consumed by navigation and the learning hub. Every product module now has a
working implementation and is marked **Available**; the practice module holds
the bot roster, bot move selection, and bot game replay helpers. The shared
chess domain types (`Square`, `Piece`, `Move`, `BoardPosition`) remain the
common vocabulary across modules.

Separation of concerns:

- **Routes** — `src/app/**` (server components by default)
- **UI components** — `src/components/**` (client components only where interaction requires it)
- **Server actions & API** — `src/server/actions/**`, `src/app/api/**`
- **Database** — `src/server/db/**`, `prisma/**`
- **Business logic** — `src/modules/**`, `src/lib/**`
- **Validation** — `src/server/validation/**`
- **Hooks & utilities** — `src/hooks/**`, `src/lib/**`
- **Types** — `src/types/**`
- **Data imports** — `src/data/**`
- **Tests** — `tests/**`

## Authentication

- Registration with username, email, and password; login by **either** email or
  username. No email verification or OTP is required.
- Passwords are hashed with **Argon2id** (19 MiB, 2 iterations, 1 lane) via
  `@node-rs/argon2`. Plain-text passwords are never stored or logged.
- Sessions are random 256-bit tokens stored in an `httpOnly`, `sameSite=lax`
  cookie (`chesslyte_session`, 30 days). Only the SHA-256 hash of the token is
  persisted in the `Session` table, so a database leak cannot be used to hijack
  sessions.
- Logout deletes the current session; changing the password signs out all
  other sessions.
- Protected routes live under the `(app)` route group and are guarded by
  `requireUser()` in the layout and in every mutating server action. Auth pages
  redirect signed-in users to the dashboard via `requireGuest()`.
- Login errors are generic and timed consistently (dummy hash verification for
  unknown accounts) to reduce account enumeration.
- Redirect targets (`next`) are validated to same-origin absolute paths to
  prevent open redirects.

## Database schema

`prisma/schema.prisma` is designed to grow with every milestone:

- **Identity & access** — `User`, `Session`, `UserProfile`, `UserSettings`
- **Progress & activity** — `DailyActivity`, `StreakHistory`, `UserStatistics`
- **Openings & traps** — `Opening`, `OpeningVariation`, `OpeningLesson`, `Trap`
- **Opening learning** — `OpeningProgress` (favorites/completion),
  `OpeningRepertoire` + `RepertoireItem` (personal repertoires), and
  `OpeningPracticeProgress` (mastery, accuracy, ease factor, review schedule)
- **Trap training** — `TrapProgress` (learn/practice/defense completion and
  attempt counts)
- **Puzzles** — `Puzzle` (validated FEN/UCI solution, accepted lines, themes,
  categories, rating metadata, source attribution, daily date), `PuzzleAttempt`
  (mode, rated flag, rating delta, idempotent `attemptToken`, session link),
  `PuzzleProgress` (per-user attempt/solve/hint/time aggregates and
  `ratedAttempted`/`ratedSolved`), `PuzzleRatingHistory` (one row per counted
  rated attempt), and `PuzzleSession` (Puzzle Rush / Survival run summaries);
  `UserStatistics` stores `puzzleRating`, `puzzlePeakRating`,
  `puzzleRatedAttempts`, and `puzzleRatedSolved`, and `UserSettings` stores the
  preferred puzzle difficulty
- **Training** — `TrainingLesson`, `LessonProgress`
- **Play** — `Game`, `GameMove`, `FriendInvitation`
- **Achievements & rankings** — `Achievement`, `UserAchievement`, `LeaderboardStatistic`

The schema uses appropriate foreign keys, unique constraints, and indexes.
Derived values (streak length, board state, win rates) are computed rather than
duplicated. `UserStatistics` and `LeaderboardStatistic` are explicit aggregate
tables for read-heavy screens; event tables remain the source of truth.

## Design system

- **Brand color:** forest green (`--primary`, `oklch(0.455 0.088 155)` in light,
  `oklch(0.73 0.1 155)` in dark).
- **Complementary accent:** warm amber (`--highlight`), used sparingly (logo
  square, in-development badges).
- **Neutrals:** muted, slightly green-tinted greys for backgrounds, cards, and
  borders. Most of the interface stays neutral.
- **Typography:** Geist Sans throughout, with a monospace stack token reserved
  for notation and clocks.
- **Shape:** 10–16px radii (`--radius: 0.7rem` with `md`/`lg`/`xl`/`2xl` steps),
  thin borders, soft ring-based card elevation instead of heavy shadows.
- **Motion:** short, restrained transitions; collapsible navigation animates
  height and opacity; `prefers-reduced-motion` is respected globally.
- **Themes:** light and dark tokens defined together in `src/app/globals.css`
  and driven by `next-themes` (light / dark / system).
- **Accessibility:** skip link, visible focus rings, semantic landmarks,
  labelled controls, `aria-invalid`/`aria-describedby` form wiring, keyboard
  operable Radix primitives, and `aria-current="page"` navigation state.

Settings → Appearance lets users switch the theme; the header also contains a
quick theme toggle.

## Routes

| Route | Status | Notes |
| --- | --- | --- |
| `/` | Available | Landing page |
| `/login`, `/register` | Available | Credentials auth |
| `/dashboard` | Available | Real stats from the database with honest empty states |
| `/learn` | Available | Learning hub listing module status |
| `/learn/openings` | Available | Searchable/filterable opening library (curated + Lichess reference families) |
| `/learn/openings/[slug]` | Available | Opening detail: interactive board, branching variations, move explanations, strategy, favorites/completion, save to repertoire |
| `/learn/openings/explorer` | Available | Variation explorer for all 3,865 Lichess reference lines with board and position labels |
| `/learn/openings/practice` | Available | White/Black opening trainer with hints, feedback, mastery, spaced repetition |
| `/learn/openings/repertoire` | Available | Personal repertoires with custom PGN/SAN/FEN lines |
| `/learn/traps` | Available | Verified trap library with search/filter and progress |
| `/learn/traps/[slug]` | Available | Trap detail and Learn / Practice / Defense training modes |
| `/learn/middlegame` | Available | Middlegame Academy landing: search/filterable 34-lesson library, levels, learning paths, mastery/progress |
| `/learn/middlegame/practice` | Available | Strategic exercise queue and play-vs-Stockfish study-position playground |
| `/learn/middlegame/[slug]` | Available | Middlegame lesson detail: objective, explanation, interactive annotated example, common mistakes, source attribution, completion |
| `/learn/middlegame/[slug]/exercise` | Available | Best-move exercise: board play, hints, timer, candidate comparison, Stockfish reference, mastery feedback |
| `/learn/endgames` | Available | Endgame Academy landing: search/filterable 27-lesson library, levels, learning paths, mastery/progress |
| `/learn/endgames/practice` | Available | Endgame drill queue with search/filter and recommended next drill |
| `/learn/endgames/[slug]` | Available | Endgame lesson detail with interactive annotated example, common mistakes, source attribution, completion |
| `/learn/endgames/[slug]/practice` | Available | Play-vs-Stockfish endgame drill with validated objective, engine replies, hints, adjustable strength, retry, and live analysis |
| `/learn/progress` | Available | Personal learning progress across both academies: completion, mastery, accuracy, paths, and recent practice |
| `/learn/checkmate-patterns` | Available | Checkmate Academy landing: beginner, intermediate, and advanced patterns |
| `/learn/checkmate-patterns/[slug]` | Available | Checkmate pattern detail: interactive board, verified moves, explanation, and practice |
| `/learn/checkmate-patterns/practice` | Available | Checkmate practice: pattern identification, mating move, combinations, and mate in 1–3 |
| `/learn/chess-styles` | Available | Chess Styles landing: aggressive, positional, tactical, defensive, dynamic, and endgame-oriented |
| `/learn/chess-styles/[slug]` | Available | Style detail: philosophy, plans, strengths/weaknesses, annotated examples, exercises, Stockfish comparisons |
| `/learn/chess-styles/assessment` | Available | Optional style assessment using practical positions, saved as playing tendencies |
| `/learn/chess-styles/profile` | Available | Personal style profile with tendency breakdown and weaker-area training links |
| `/learn/practice` | Available | Practice hub: play Stockfish bots rated 400–2800 Elo with Off / One move / Multimove premoves, choose your side, take back moves, copy PGN, and jump to focused skill drills |
| `/analysis` | Available | Interactive board, Stockfish analysis, FEN/PGN I/O, variations, game review |
| `/puzzles` | Available | Puzzle dashboard: practice rating, progress, daily challenge, modes, custom session form, activity and rating charts |
| `/puzzles/train` | Available | Puzzle trainer with rated/casual/daily/theme/custom/mistake/solved/recommended modes, forced replies, hints, solutions, and navigation |
| `/puzzles/rush` | Available | Timed Puzzle Rush (3 minutes, 3 lives) with live score/streak/lives and persisted session summary |
| `/puzzles/survival` | Available | Survival mode (one life, no clock) with persisted session summary |
| `/puzzles/themes` | Available | Searchable explorer for all 21 tactical categories with counts, rating ranges, and practice links |
| `/puzzles/mistakes` | Available | Unsolved mistake review queue from failed attempts |
| `/puzzles/history` | Available | Filterable attempt history and Puzzle Rush / Survival session scores |
| `/puzzles/rating` | Available | Practice rating graph, rating history table, and documented calculation method |
| `/play` | Available | Redirects to Play a Friend |
| `/play/friend` | Available | Play a Friend: private rooms, room codes, invite links, time controls, friends and invitations |
| `/play/friend/game/[id]` | Available | Live multiplayer game: server-authoritative clocks, moves, draw/resign, rematch, spectator mode |
| `/play/friend/join/[code]` | Available | Join a private room from an invite link or room code |
| `/play/friend/history` | Available | Completed game history with replay and PGN export |
| `/play/friend/history/[id]` | Available | Move-by-move replay and PGN export for a completed game |
| `/leaderboard` | Available | Global leaderboards with search, pagination, and current-user rank |
| `/assistant` | Available | AI Assistant: contextual tutor chat, quick actions, saved conversation history |
| `/assistant/review` | Available | AI game review: server Stockfish analysis first, then grounded AI explanations |
| `/coach` | Available | Personalized coach: deterministic recommendations from recorded progress |
| `/profile` | Available | Profile overview from the database |
| `/settings` → `/settings/profile` | Available | Profile editing |
| `/settings/account` | Available | Account details, username/password change, data export, account deletion |
| `/settings/preferences` | Available | Board/piece customization, premove mode, gameplay/training defaults, timezone, AI preferences |
| `/settings/appearance` | Available | Account-persisted light, dark, and system theme |
| `/settings/ai` | Available | AI enable/disable, floating assistant visibility, explanation style, and usage summary |
| `/settings/voice` | Available | Voice Coach enable/mute, coach voice selection, playback speed, voice preview, provider status, and usage summary |
| `/settings/privacy` | Available | Profile/game visibility, friend-request and online-status privacy, AI history privacy |
| `/settings/notifications` | Available | Notification preferences for requests, invitations, rematches, achievements, milestones, and reminders |
| `/progress` | Available | Training statistics: 30-day activity, puzzle rating, accuracy, distribution, and completion charts |
| `/profile/[username]` | Available | Public profile respecting profile visibility settings |
| `/api/account/export` | Available | Authenticated JSON data export |
| `/api/voice/speech` | Available | Authenticated Voice Coach synthesis (cached AI speech, rate limits, OpenAI-compatible `/audio/speech`) |
| `/api/health` | Available | Database connectivity check |
| `/api/openings/variations/[id]` | Available | Authenticated move-annotation lookup for Lichess reference variations |

## Testing

```bash
npm test          # unit tests (Vitest)
npm run lint      # ESLint
npm run typecheck # TypeScript
npm run build     # production build
```

Tests cover redirect safety, streak calculation, Zod validation schemas
(registration, login, profile, preferences, password change), Argon2id
hashing/verification, and session token handling, plus Milestone 02 coverage:

- `tests/chess-game.test.ts` — legal/illegal moves, check/checkmate, stalemate,
  castling, en passant, promotion, draws (threefold, fifty-move, insufficient
  material), undo/redo, captured pieces, FEN/PGN import/export, notation helpers
- `tests/engine-uci.test.ts` — UCI info/bestmove/id/option parsing, multiline
  chunks, score normalization to White's perspective, mate formatting
- `tests/stockfish-client.test.ts` — worker lifecycle, handshake, de-duplicated
  initialization, MultiPV/skill options, time/depth limits, superseding searches,
  cancellation, failure/error recovery, retry, shutdown
- `tests/stockfish-real.test.ts` — boots the bundled Stockfish 19 WASM engine in
  Node and verifies real evaluations, mate scores, best moves, and
  position-dependent scores
- `tests/analysis-review.test.ts` — opening book legality/matching, win
  probability and accuracy math, classification thresholds, missed
  opportunities, terminal checkmate handling, cancellation, settings
  normalization
- `tests/analysis-tree.test.ts` — move tree/variations, navigation, branching,
  promotions, FEN loading, PGN round-trip

Milestone 03 coverage:

- `tests/openings-content.test.ts` — required opening coverage and metadata,
  chess.js legality and annotation alignment for every curated variation,
  Lichess TSV parsing/legality/attribution (3,865 lines), PGN/SAN user input
  parsing, trap legality, mate endings, practice/defense sequences, spaced
  repetition math, session frames, and opening variation trees
- `tests/traps-stockfish.test.ts` — uses the bundled Stockfish 19 Lite engine to
  confirm every mating trap ends in checkmate, every non-mating trap ends with a
  winning evaluation for the trap side, and every defensive continuation stays
  playable

Milestone 04 coverage:

- `tests/puzzles.test.ts` — category definitions and Lichess theme mapping,
  objective and difficulty derivation, rating/Elo math and K-factor/clamping,
  solution replay, prefix/alternative-line matching and explanations, vendored
  puzzle dataset integrity (29,013 unique rows, all 21 categories, required
  themes, sample chess.js validation), invalid FEN/illegal-move rejection,
  accepted-line/daily-date parsing, and incremental import deduplication with
  source metadata
- `tests/puzzle-attempts.test.ts` — idempotent duplicate attempt-token handling
  without statistics/rating mutation, token-mismatch rejection,
  first-rated-attempt-only rating behavior with replay handling, and
  timezone-aware daily activity plus unqualified Rush/Survival attempts

Milestone 05 coverage:

- `tests/academy-content.test.ts` — complete 34 middlegame / 27 endgame topic
  and category coverage, all five levels and four learning paths, source
  metadata and placeholder rejection, Zod/chess.js parser rejection cases
  (invalid FEN, illegal moves, annotation mismatch, duplicate rules, illegal
  accepted/candidate moves, invalid objective metadata, terminal drill), move
  helper normalization, objective evaluation (checkmate win/loss, promotion,
  draw, target plies, illegal input), and mastery/accuracy math
- `tests/academy-attempts.test.ts` — idempotent duplicate attempt tokens without
  writing progress or study stats, token mismatch rejection, first-attempt
  completion stats, failed-attempt handling without mastery increase, manual
  completion/uncompletion and daily activity rollback, and exercise-completed
  protection
- `tests/academy-stockfish.test.ts` — boots Stockfish 19 and verifies every
  endgame drill starts active, has a legal best move/evaluation, and its
  objective (promotion/checkmate winning for the user, draw drills not losing)
  matches the expected side-to-move perspective

Milestone 06–10 coverage:

- `tests/checkmate-academy.test.ts` — checkmate pattern coverage, legal
  positions, verified move sequences, and practice exercise validation
- `tests/chess-styles.test.ts` — six style curricula, annotated examples,
  alternative move comparisons, assessment scoring, and tendency profiles
- `tests/multiplayer-logic.test.ts` — room codes, time controls, clock
  calculations, and multiplayer state rules
- `tests/progress.test.ts` — timezone/streak boundaries (including future day
  keys after a timezone change and per-user activity dates), XP rules, activity
  deduplication, manual lesson-event detection, achievement evaluation and
  catalog sync, notification preference filtering
- `tests/leaderboard.test.ts` — metric definitions and formatting, paginated
  ranking and username search parameterization, current-user placement, rated
  puzzle-attempt requirement for the puzzle rating board, and empty results
- `tests/settings.test.ts` — settings validation/coercion, board theme and
  piece set mappings, privacy/notification schemas, and theme persistence input
- `tests/ai-assistant.test.ts` — AI context sanitisation and task trimming,
  invalid FEN/Stockfish-claim response guards, OpenCode chat-completions request
  formatting, typed error/timeout/empty-response handling without secret
  leakage, AI-off-by-default configuration gating, and genuine server-side
  Stockfish analysis (including native `fetch` preservation)
- `tests/practice.test.ts` — bot roster coverage from 400 to 2800 Elo, engine
  profile bounds, Elo-limited and compact search options, random/engine/fallback
  bot move selection, SAN replay into position/status/material/check square, and
  PGN generation with players and result
- `tests/premove.test.ts` — premove FEN flipping and en-passant handling,
  single and chained virtual previews, invalid and king-capture candidate
  filtering, promotion premoves, applying/solving premoves on the real position
  (wrong turn, check, illegal moves), and Off / One move / Multimove queue
  limits
- `tests/stockfish-client.test.ts` — strength-limiting options (`UCI_LimitStrength`
  and clamped `UCI_Elo`) for bot searches and resetting them for normal analysis

Milestone 11 coverage:

- `tests/voice-notation.test.ts` — chess notation pronunciation for piece moves,
  captures, checks, checkmates, castling, promotions, disambiguation, move
  annotations, prose squares versus pawn moves, SAN stripping for practice
  guidance, Markdown cleanup, and sentence-boundary truncation
- `tests/voice-narration.test.ts` — context-aware narration rules: Training
  speaks the demonstrated move, Practice guides without revealing SAN, Mastery
  never speaks moves/titles/annotations/hints, puzzle intro/feedback cues,
  reviewed-move narration, and game-review summaries
- `tests/voice-coach.test.ts` — Voice Coach configuration defaults/overrides,
  server-only secret redaction, OpenCode/OpenAI-compatible speech endpoint and
  request formatting, typed provider error mapping, content-addressed cache
  keys, settings validation/normalization/persistence, and partial update rules

## Chess engine

- **Engine**: Stockfish 19 Lite, single-threaded WebAssembly build from the
  `stockfish` / `stockfish.js` v19.0.2 release, vendored in
  `public/engine/` with its GPLv3 license and checksums documented in
  [`public/engine/README.md`](./public/engine/README.md). The lite build is
  ~1.8 MB (rather than ~94 MB for the full build), needs no cross-origin
  isolation, and is far stronger than human play while loading quickly and
  meeting mobile CPU constraints.
- **Worker lifecycle**: the engine module is code-split and loaded lazily on the
  analysis page via dynamic import; the Web Worker is created only when
  initialization starts. A shared singleton with reference counting prevents
  duplicate initialization, cleans up on unmount, and terminates the worker on
  shutdown. `public/engine/chesslyte-stockfish-worker.js` bootstraps the engine,
  buffers early UCI messages, verifies the WASM asset is reachable, and reports
  boot failures immediately.
- **Protocol**: `src/modules/engine/stockfish-client.ts` implements the UCI
  handshake (`uci` / `uciok` / `isready` / `readyok`), option configuration
  (`MultiPV`, `Skill Level`), `position fen`, `go depth` / `go movetime`,
  throttled `info` parsing (depth, seldepth, nodes, nps, hashfull, time,
  MultiPV, score cp/mate, WDL, PV), `bestmove`/`ponder`, and `stop`.
- **Search management**: new positions supersede active searches, only the
  latest queued request runs, cancellation resolves cleanly, and a stop watchdog
  recovers from an unresponsive worker. UI state is keyed by position/settings
  so stale results can never appear under a different position.
- **Strength**: Skill Level is configurable 0–20. For game review, full strength
  (20) is always used for consistent comparisons.
- **Mobile defaults**: coarse pointers, narrow viewports, or ≤4 logical cores
  default to depth 10, 800 ms time cap, and 2 lines on mobile (desktop defaults:
  depth 16, 1.5 s cap, 3 lines). All limits remain user-configurable.

## Game review and accuracy calculation

The game review infrastructure lives in `src/modules/analysis/review.ts` and is
wired into the analysis page's **Game review** panel. It analyzes each position
on the reviewed line once with the engine (N + 1 positions for N moves), skips
the engine for already-terminal positions (checkmate/draw are scored directly),
and compares evaluations before and after every move from the mover's
perspective. Review depth, time cap, and centipawn thresholds are configurable
in the panel.

**Classification** (centipawn loss from the mover's perspective; default
thresholds, all configurable):

- **Best move** — the played move matches the engine's reported best move.
- **Good** — non-best move below the inaccuracy threshold.
- **Inaccuracy** — ≥ 50 cp loss.
- **Mistake** — ≥ 100 cp loss.
- **Blunder** — ≥ 250 cp loss.

**Missed opportunity** — the position before the move was clearly winning for
the mover (≥ 200 cp or a forced mate for the mover) and the played move was not
best and either dropped at least the inaccuracy threshold or gave up the forced
mate.

**Accuracy** (`ACCURACY_METHOD_ID = "winprob-logistic-v1"`):

- Win probability from the mover's perspective:
  `100 / (1 + exp(-0.00368208 × cp))`
- Per-move accuracy:
  `clamp(103.1668 × exp(-0.04354 × (winProbBefore − winProbAfter)) − 3.1669, 0, 100)`
- Forced mates map to `±mateScoreCp` (default `±10000`) for centipawn-loss and
  win-probability comparisons.
- A side's accuracy is the arithmetic mean of its reviewed moves' accuracies;
  overall accuracy is the arithmetic mean across all reviewed moves.

This method is documented in the UI ("How accuracy is calculated") and in
code; it is a win-probability-based estimate, not a claim of exact or official
accuracy. The same description is returned with every `GameReview`
(`accuracyMethodDescription`).

**Opening identification** uses a curated built-in opening book
(`src/modules/analysis/openings.ts`) matched by SAN prefix; entries are
validated for legality by the test suite. It identifies common openings and
variations without an external service and reports when a line is not in the
book.

## Opening content, repertoire, and practice

- **Sources** — the opening library combines original Chesslyte editorial guides
  for 23 core openings with the
  [Lichess chess-openings](https://github.com/lichess-org/chess-openings)
  dataset (CC0 1.0, vendored under `content/openings/lichess/` at commit
  `48a8c0e733facfdc9a3723fe882e51ec28014074`, retrieved 2026-12-29). Every
  imported `Opening` and `OpeningVariation` stores its source name, URL,
  license, notes, and retrieval date.
- **Import pipeline** — `src/modules/openings/content-parse.ts` validates the
  JSON/TSV files with Zod and chess.js, aligns move annotations, checks trap
  divergence at the critical mistake, and parses PGN movetext; `src/server/
  content/import.ts` upserts openings, variations, and traps idempotently;
  `scripts/import-content.ts` exposes `npm run content:import` and
  `prisma/seed.ts` calls the same importer. The import creates 23 curated
  openings (76 curated variations), 112 reference families, 3,865 Lichess
  reference variations, and 13 verified traps.
- **Opening guides** — each curated family includes description, historical
  context, strategic plans, typical pawn structures, tactical motifs,
  strengths, weaknesses, common mistakes, recommended skill, and per-move
  annotations on its main line and variations. The board explorer builds a
  branching variation tree so users can select variations, step backward and
  forward, undo/redo, reset, flip, or play a legal move to explore a branch.
  Reference families show their imported Lichess lines, main line, and
  move-by-move position labels.
- **Mastery and spaced repetition** — practice results are stored per user and
  target (`variation:<id>` or `repertoire:<id>`) with attempts, correct count,
  streak, best streak, mastery 0–5, ease factor, interval days, last practiced
  time, and next review time. A line counts as correct only when completed
  cleanly with no wrong attempts or hints; using a hint, solution reveal, or
  making a wrong move marks the rep for earlier review.

  Spaced repetition uses a simplified SM-2 schedule:

  - First success in a streak → review in **1 day**; second → **3 days**; each
    further success → previous interval × ease factor (rounded, capped at
    **60 days**).
  - Ease factor starts at **2.5**, rises by **0.1** on correct reps (cap 3.0),
    and drops by **0.2** on mistakes (floor 1.3).
  - An incorrect rep resets the streak and interval to **1 day** and lowers
    mastery by one (floor 0); a correct rep raises mastery by one (cap 5).

  This method is documented in the practice UI and in
  `src/modules/openings/practice.ts` (`PRACTICE_METHOD_DESCRIPTION`).

## Opening traps and training

- **Verification** — every trap line and defensive continuation is validated
  with chess.js during import and tests. `tests/traps-stockfish.test.ts` runs
  Stockfish 19 Lite over every trap: mating traps must actually end in
  checkmate, non-mating traps must finish with the trap side clearly ahead
  (≥ 120 cp or mating), and the documented defense line must remain playable.
- **Learn mode** demonstrates the line with Play/Pause and step controls,
  per-move explanations, red/green tactical arrows for the critical mistake and
  punishment, and marks the trap learned when the line reaches the end.
- **Practice mode** starts at the position after the victim's critical mistake
  and asks the learner (playing the trapping side) to find the punishment
  sequence. Wrong legal moves are rejected with feedback, hints reveal the next
  move and arrow, Show solution reveals the line and records a miss, and
  completing the punishment shows the tactical outcome and explanation.
- **Defense mode** lets the learner play the defending side while the opponent
  follows the trap line automatically. Following the trap line to the critical
  mistake springs the trap (with punishment demonstrated); stepping off the
  line or finding the documented safe defense at the critical moment records a
  successful defense.
- **Progress** — `TrapProgress` stores learn/practice/defense completion,
  attempt count, and correct count per user and trap, and the UI updates badges
  immediately.

## Puzzle data, modes, and rating

- **Dataset and licensing** — the vendored
  `content/puzzles/lichess-puzzles.csv.zst` (1.6 MB compressed) contains 29,013
  real puzzles sampled from the official Lichess open puzzle database (CC0 1.0
  Universal). The full archive URL, SHA-256 hash, sampling criteria, and
  attribution are documented in
  [`content/puzzles/README.md`](./content/puzzles/README.md). The importer
  accepts the official CSV/Zstandard format and can ingest a larger file or the
  full database on demand; it never synthesizes positions.
- **Validation and incremental import** — every imported record is checked for
  a valid FEN, a legal UCI solution line of at least two plies that is
  consistent with the position, and optional accepted alternative lines. Rows
  are deduplicated by `externalId`, validated with chess.js, batched with
  `skipDuplicates`, and counted as inserted/existing/invalid. Theme tags are
  mapped to the 21 Chesslyte categories (multiple categories per puzzle) while
  preserving the raw themes, difficulty, rating, popularity, opening tags, and
  source metadata.
- **Trainer behavior** — the server validates every user move against the
  stored solution prefix and accepted lines, automatically appends the
  opponent's forced reply, and returns the resulting FEN, SAN/UCI move, rating
  update, and solution explanation. Multi-move solutions advance ply by ply;
  illegal or wrong moves get immediate feedback and record a failed attempt;
  hints reveal the next solution move and count toward the attempt. The puzzle
  board supports drag-and-drop, click-to-move, promotion, check/last-move
  highlights, flip/reset, coordinates, keyboard shortcuts, and touch.
- **Modes and sessions** — Rated (first attempt per puzzle affects rating),
  Casual, Daily Challenge (database `DailyDate` selection with a deterministic
  date-based fallback if no dated row is present), Theme practice, Custom
  sessions with configurable theme/difficulty/rating range/count, Mistake
  review, Previously solved review, Recommended, and timed Puzzle Rush / Survival
  sessions. Rush/Survival sessions persist duration, score, attempted, solved,
  and best streak, and appear in history.
- **Rating and statistics** — `src/modules/puzzles/rating.ts` implements the
  documented Elo-style practice rating (`PUZZLE_RATING_METHOD`): initial 1200,
  expected score `1 / (1 + 10^((puzzle − user) / 400))`, K = 40/32/24 by rated
  attempt count, bounded 400–3000, minimum ±1 change. Only the first rated
  attempt per puzzle counts; replays and non-rated modes are recorded but do not
  change rating. `recordPuzzleAttempt` runs in a transaction, deduplicates by
  unique `attemptToken`, updates `PuzzleProgress`, `UserStatistics`,
  `PuzzleRatingHistory` (rated only), and `DailyActivity`, and prevents
  duplicate solves from inflating unique solved counts. The UI and rating page
  state that this is a Chesslyte practice rating, not an official over-the-board
  or online chess rating.
- **Progress and recommendations** — solved count, attempts, accuracy, average
  solve time, current/peak rating, strongest/weakest themes, and daily activity
  are computed from stored attempts and progress. Recommended mode prioritizes
  previously missed puzzles near the user's rating, then weak themes (low
  accuracy with at least two attempts), the configured difficulty preference,
  nearby-rated unattempted puzzles, and excludes solved/excluded puzzles.
  History supports result and mode filters, and mistake review links directly
  back into the trainer.

## Roadmap

Milestone 01 established the foundation, Milestone 02 delivered the chess core,
Stockfish engine, analysis workspace, and game-review foundation, Milestone 03
delivered the opening library, content pipeline, personal repertoires,
spaced-repetition opening practice, and verified trap training, Milestone 04
delivered the real-dataset Puzzle Academy with trainer, modes, puzzle rating,
history, and recommendations, Milestone 05 delivered the Middlegame & Endgame
Academies with structured validated lessons, interactive examples, best-move
exercises, play-vs-Stockfish drills, learning paths, and mastery/progress,
Milestone 06 delivered the Checkmate Academy, Chess Style Academy, pattern and
style practice, and optional style assessment, Milestone 07 delivered private
real-time multiplayer with friends, invitations, spectators, and game history,
Milestone 08 delivered the contextual AI chess tutor, game review,
personalised coach, and AI settings, Milestone 09 delivered centralized progress
tracking, streaks, XP, achievements, leaderboards, profiles, and statistics
charts, Milestone 10 delivered account-persisted appearance and board
customization, gameplay/training/privacy/notification settings, account export
and deletion, notifications, and production-readiness hardening, and Milestone
11 delivered the shared Voice Coach narration system with a dedicated AI
text-to-speech provider, cached audio, chess-aware pronunciation, context-aware
guidance, browser speech fallback, and account-persisted voice preferences. The
focused practice hub (`/learn/practice`) adds casual bot play from 400 to 2800
Elo plus links to every skill drill. All product modules are now available in
`src/modules/registry.ts`, the AI assistant is opt-in and off by default, and
Voice Coach narration is off per user by default.
