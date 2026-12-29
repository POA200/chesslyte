export type AcademyTrack = "middlegame" | "endgame";

export const ACADEMY_LEVELS = [
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
  "EXPERT",
  "MASTER",
] as const;

export type AcademyLevel = (typeof ACADEMY_LEVELS)[number];

export const ACADEMY_LEVEL_LABELS: Record<AcademyLevel, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
  EXPERT: "Expert",
  MASTER: "Master",
};

export const ACADEMY_LEVEL_ORDER: Record<AcademyLevel, number> = {
  BEGINNER: 0,
  INTERMEDIATE: 1,
  ADVANCED: 2,
  EXPERT: 3,
  MASTER: 4,
};

export interface AcademyTopicDefinition {
  slug: string;
  title: string;
}

export interface AcademyCategoryDefinition {
  id: string;
  track: AcademyTrack;
  label: string;
  description: string;
  topics: readonly AcademyTopicDefinition[];
}

export const MIDDLEGAME_CATEGORIES: readonly AcademyCategoryDefinition[] = [
  {
    id: "positional-fundamentals",
    track: "middlegame",
    label: "Positional Fundamentals",
    description:
      "Understand how pieces, pawns, squares, files, and space shape every middlegame plan.",
    topics: [
      { slug: "middlegame-piece-activity", title: "Piece Activity" },
      { slug: "middlegame-piece-coordination", title: "Piece Coordination" },
      { slug: "middlegame-worst-placed-piece", title: "Improving the Worst-Placed Piece" },
      { slug: "middlegame-weak-squares", title: "Weak Squares" },
      { slug: "middlegame-outposts", title: "Outposts" },
      { slug: "middlegame-space-advantage", title: "Space Advantage" },
      { slug: "middlegame-open-files", title: "Open Files" },
      { slug: "middlegame-semi-open-files", title: "Semi-Open Files" },
      { slug: "middlegame-weak-pawns", title: "Weak Pawns" },
      { slug: "middlegame-isolated-pawns", title: "Isolated Pawns" },
      { slug: "middlegame-doubled-pawns", title: "Doubled Pawns" },
      { slug: "middlegame-backward-pawns", title: "Backward Pawns" },
      { slug: "middlegame-hanging-pawns", title: "Hanging Pawns" },
      { slug: "middlegame-pawn-chains", title: "Pawn Chains" },
      { slug: "middlegame-pawn-breaks", title: "Pawn Breaks" },
    ],
  },
  {
    id: "strategic-concepts",
    track: "middlegame",
    label: "Strategic Concepts",
    description:
      "Learn the long-term ideas behind planning, prophylaxis, exchanges, and positional sacrifices.",
    topics: [
      { slug: "middlegame-minority-attack", title: "Minority Attack" },
      { slug: "middlegame-king-safety", title: "King Safety" },
      { slug: "middlegame-good-bishop-bad-bishop", title: "Good Bishop vs Bad Bishop" },
      { slug: "middlegame-bishop-vs-knight", title: "Bishop vs Knight" },
      { slug: "middlegame-rook-activity", title: "Rook Activity" },
      { slug: "middlegame-prophylaxis", title: "Prophylaxis" },
      { slug: "middlegame-initiative", title: "Initiative" },
      { slug: "middlegame-piece-exchanges", title: "Piece Exchanges" },
      { slug: "middlegame-positional-sacrifices", title: "Positional Sacrifices" },
      { slug: "middlegame-restriction", title: "Restriction" },
      { slug: "middlegame-central-control", title: "Central Control" },
      { slug: "middlegame-imbalances", title: "Imbalances" },
      { slug: "middlegame-long-term-planning", title: "Long-Term Planning" },
    ],
  },
  {
    id: "tactical-concepts",
    track: "middlegame",
    label: "Tactical Concepts",
    description:
      "Train calculation, candidate moves, forcing sequences, combination recognition, and defensive resources.",
    topics: [
      { slug: "middlegame-calculation", title: "Calculation" },
      { slug: "middlegame-candidate-moves", title: "Candidate Moves" },
      { slug: "middlegame-forcing-moves", title: "Forcing Moves" },
      { slug: "middlegame-combination-recognition", title: "Combination Recognition" },
      { slug: "middlegame-tactical-opportunities", title: "Tactical Opportunities" },
      { slug: "middlegame-defensive-resources", title: "Defensive Resources" },
    ],
  },
];

export const ENDGAME_CATEGORIES: readonly AcademyCategoryDefinition[] = [
  {
    id: "king-and-pawn",
    track: "endgame",
    label: "King and Pawn",
    description:
      "Master opposition, key squares, pawn races, and the geometry that decides pawn endgames.",
    topics: [
      { slug: "endgame-opposition", title: "Opposition" },
      { slug: "endgame-key-squares", title: "Key Squares" },
      { slug: "endgame-rule-of-the-square", title: "Rule of the Square" },
      { slug: "endgame-triangulation", title: "Triangulation" },
      { slug: "endgame-zugzwang", title: "Zugzwang" },
      { slug: "endgame-passed-pawns", title: "Passed Pawns" },
      { slug: "endgame-outside-passed-pawn", title: "Outside Passed Pawns" },
      { slug: "endgame-pawn-races", title: "Pawn Races" },
    ],
  },
  {
    id: "rook-endgames",
    track: "endgame",
    label: "Rook Endgames",
    description:
      "Study the most common practical endings: Lucena, Philidor, Vancura, active rooks, and checking from behind.",
    topics: [
      { slug: "endgame-lucena-position", title: "Lucena Position" },
      { slug: "endgame-philidor-position", title: "Philidor Position" },
      { slug: "endgame-vancura-position", title: "Vancura Position" },
      { slug: "endgame-active-rook", title: "Active Rook" },
      { slug: "endgame-checking-from-behind", title: "Checking from Behind" },
      { slug: "endgame-rook-and-pawn-vs-rook", title: "Rook and Pawn vs Rook" },
    ],
  },
  {
    id: "minor-piece-endgames",
    track: "endgame",
    label: "Minor Piece Endgames",
    description:
      "Handle bishop and knight endings, colour complexes, and minor-piece conversion.",
    topics: [
      { slug: "endgame-bishop-vs-knight", title: "Bishop vs Knight" },
      { slug: "endgame-same-colored-bishops", title: "Same-Colored Bishops" },
      { slug: "endgame-opposite-colored-bishops", title: "Opposite-Colored Bishops" },
      { slug: "endgame-knight-endgames", title: "Knight Endgames" },
      { slug: "endgame-bishop-and-pawns", title: "Bishop and Pawns" },
    ],
  },
  {
    id: "queen-endgames",
    track: "endgame",
    label: "Queen Endgames",
    description:
      "Calculate queen checks, perpetual motifs, king safety, and dangerous passed pawns.",
    topics: [
      { slug: "endgame-queen-and-pawn-vs-queen", title: "Queen and Pawn vs Queen" },
      { slug: "endgame-perpetual-check", title: "Perpetual Check" },
      { slug: "endgame-queen-king-safety", title: "King Safety" },
      { slug: "endgame-queen-passed-pawn", title: "Passed Pawn Promotion Threats" },
    ],
  },
  {
    id: "fundamental-checkmates",
    track: "endgame",
    label: "Fundamental Checkmates",
    description:
      "Convert the basic mates reliably: queen, rook, two bishops, and bishop and knight.",
    topics: [
      { slug: "endgame-king-queen-vs-king", title: "King and Queen vs King" },
      { slug: "endgame-king-rook-vs-king", title: "King and Rook vs King" },
      { slug: "endgame-two-bishops-vs-king", title: "Two Bishops vs King" },
      { slug: "endgame-bishop-knight-vs-king", title: "Bishop and Knight vs King" },
    ],
  },
];

export const ACADEMY_CATEGORIES: readonly AcademyCategoryDefinition[] = [
  ...MIDDLEGAME_CATEGORIES,
  ...ENDGAME_CATEGORIES,
];

export function categoriesForTrack(track: AcademyTrack): readonly AcademyCategoryDefinition[] {
  return track === "middlegame" ? MIDDLEGAME_CATEGORIES : ENDGAME_CATEGORIES;
}

export function allTopicsForTrack(track: AcademyTrack): AcademyTopicDefinition[] {
  return categoriesForTrack(track).flatMap((category) => [...category.topics]);
}

export function getAcademyCategory(id: string | null | undefined) {
  if (!id) return null;
  return ACADEMY_CATEGORIES.find((category) => category.id === id) ?? null;
}

export function getAcademyTopic(slug: string) {
  for (const category of ACADEMY_CATEGORIES) {
    const topic = category.topics.find((item) => item.slug === slug);
    if (topic) return { ...topic, category };
  }
  return null;
}

export interface LearningPathDefinition {
  id: string;
  track: AcademyTrack;
  title: string;
  description: string;
  /** Recommended school level range for the path. */
  levelLabel: string;
  lessonSlugs: readonly string[];
}

const positionalSlugs = MIDDLEGAME_CATEGORIES[0].topics.map((topic) => topic.slug);
const strategicSlugs = MIDDLEGAME_CATEGORIES[1].topics.map((topic) => topic.slug);
const kingPawnSlugs = ENDGAME_CATEGORIES[0].topics.map((topic) => topic.slug);
const rookSlugs = ENDGAME_CATEGORIES[1].topics.map((topic) => topic.slug);
const minorSlugs = ENDGAME_CATEGORIES[2].topics.map((topic) => topic.slug);
const queenSlugs = ENDGAME_CATEGORIES[3].topics.map((topic) => topic.slug);
const mateSlugs = ENDGAME_CATEGORIES[4].topics.map((topic) => topic.slug);

export const LEARNING_PATHS: readonly LearningPathDefinition[] = [
  {
    id: "middlegame-foundations",
    track: "middlegame",
    title: "Middlegame Foundations",
    description:
      "Start with piece activity, pawn structure, and the tactical habits every plan depends on.",
    levelLabel: "Beginner to Intermediate",
    lessonSlugs: [
      ...positionalSlugs,
      "middlegame-calculation",
      "middlegame-candidate-moves",
      "middlegame-forcing-moves",
      "middlegame-defensive-resources",
    ],
  },
  {
    id: "middlegame-strategic-mastery",
    track: "middlegame",
    title: "Strategic & Tactical Mastery",
    description:
      "Deepen your strategic understanding and sharpen combination recognition and opportunity spotting.",
    levelLabel: "Intermediate to Master",
    lessonSlugs: [
      ...strategicSlugs,
      "middlegame-combination-recognition",
      "middlegame-tactical-opportunities",
    ],
  },
  {
    id: "endgame-essentials",
    track: "endgame",
    title: "Endgame Essentials",
    description:
      "Build the pawn-ending geometry and fundamental mating technique that every player needs.",
    levelLabel: "Beginner to Intermediate",
    lessonSlugs: [...kingPawnSlugs, ...mateSlugs],
  },
  {
    id: "endgame-mastery",
    track: "endgame",
    title: "Rook, Minor & Queen Endings",
    description:
      "Master the practical theoretical endings that decide most long games.",
    levelLabel: "Intermediate to Master",
    lessonSlugs: [...rookSlugs, ...minorSlugs, ...queenSlugs],
  },
];

export function learningPathsForTrack(track: AcademyTrack): readonly LearningPathDefinition[] {
  return LEARNING_PATHS.filter((path) => path.track === track);
}

export function levelIndex(level: AcademyLevel): number {
  return ACADEMY_LEVEL_ORDER[level];
}
