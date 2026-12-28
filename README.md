# Chesslyte

Chesslyte is a calm, structured chess learning and training workspace. This
repository contains **Milestone 01 — Foundation & Design System**: the
technical foundation, database schema, authentication, application shell, and
design system that every later milestone builds on.

> Modules that are not implemented yet are labelled **Planned** or
> **In development** in the navigation and on their pages. Nothing in the app
> pretends to be finished before it is.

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
npm run db:seed       # seed achievements; optionally a demo account
```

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
| `npm run db:seed` | Seed reference data (and optional demo user) |
| `npm run db:studio` | Open Prisma Studio |
| `npm run db:reset` | Reset the database and reseed |

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string. Validated at startup in `src/lib/env.ts`. |
| `NEXT_PUBLIC_APP_URL` | No | Public base URL, used for metadata and secure-cookie detection. Falls back to the Vercel deployment URL on Vercel, otherwise `http://localhost:3000`. |
| `SEED_DEMO_USER` | No | Development only. `"true"` makes `db:seed` create the demo account. |

Missing or malformed variables fail fast with a clear error message.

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
   DATABASE_URL="postgresql://..." npm run db:seed   # achievements only
   ```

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

## Project structure

```text
prisma/
  schema.prisma        Database schema (21 models, enums, indexes)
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
    providers/         Theme and React Query providers
  data/                Static seed/reference data
  hooks/               Reusable client hooks
  lib/                 Env, navigation config, formatting, redirect safety, utils
  modules/             Business-logic boundaries per product module
  server/
    actions/           Server actions (auth, settings)
    auth/              Password hashing, session management, token helpers
    db/                Prisma client and server-side queries
    validation/        Zod schemas and error mapping
  types/               Shared application types
tests/                 Vitest unit tests
```

### Module architecture

Every product area has a boundary module under `src/modules/` that exports its
definition (name, summary, honest status, planned capabilities) and will hold
its domain logic in later milestones:

`auth`, `dashboard`, `chess` (chess core), `engine`, `openings`, `traps`,
`middlegame`, `endgame`, `checkmate-patterns`, `chess-styles`, `practice`,
`puzzles`, `multiplayer`, `analysis`, `ai-assistant`, `progress`,
`leaderboards`, `settings`.

`src/modules/registry.ts` is the single source of truth for module status and
is consumed by navigation, the learning hub, and placeholder pages. The
`chess` module already defines shared domain types (`Square`, `Piece`, `Move`,
`BoardPosition`) so the chess core can be implemented without reshaping other
modules.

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
- **Puzzles** — `Puzzle`, `PuzzleAttempt`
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
| `/learn/openings`, `/learn/traps`, `/learn/middlegame`, `/learn/endgames`, `/learn/checkmate-patterns`, `/learn/chess-styles`, `/learn/practice` | Planned | Marked development pages |
| `/puzzles`, `/play/friend`, `/analysis`, `/leaderboard` | Planned | Marked development pages |
| `/profile` | Available | Profile overview from the database |
| `/settings` → `/settings/profile` | Available | Profile editing |
| `/settings/account` | Available | Account details and password change |
| `/settings/preferences` | Available | Board/piece defaults, daily goal, sound/animation toggles |
| `/settings/appearance` | Available | Theme selection |
| `/api/health` | Available | Database connectivity check |

## Testing

```bash
npm test          # unit tests (Vitest)
npm run lint      # ESLint
npm run typecheck # TypeScript
npm run build     # production build
```

Tests cover redirect safety, streak calculation, Zod validation schemas
(registration, login, profile, preferences, password change), Argon2id
hashing/verification, and session token handling.

## Roadmap

Milestone 01 establishes the foundation. Later milestones deliver the modules
listed in `src/modules/registry.ts` — chess core, engine, openings, traps,
middlegame, endgames, checkmate patterns, chess styles, puzzles, multiplayer,
analysis, AI assistant, progress, and leaderboards — on top of this schema,
design system, and authentication layer.
