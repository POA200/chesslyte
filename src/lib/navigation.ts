import {
  BarChart3,
  BookOpen,
  Bot,
  Castle,
  CircleUserRound,
  Crown,
  GraduationCap,
  History,
  LayoutDashboard,
  LineChart,
  Palette,
  Puzzle,
  Settings,
  Sparkles,
  Swords,
  Target,
  TriangleAlert,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ModuleStatus } from "@/modules/types";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  status: ModuleStatus;
  description: string;
}

export interface NavGroup {
  id: string;
  label: string;
  defaultOpen: boolean;
  items: NavItem[];
}

export const rootNavItems: NavItem[] = [
  {
    title: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    status: "available",
    description: "Your daily overview",
  },
  {
    title: "Learn",
    href: "/learn",
    icon: GraduationCap,
    status: "available",
    description: "Browse learning paths",
  },
];

export const navGroups: NavGroup[] = [
  {
    id: "learning",
    label: "Learning paths",
    defaultOpen: true,
    items: [
      {
        title: "Openings",
        href: "/learn/openings",
        icon: BookOpen,
        status: "available",
        description: "Opening library, repertoire, and practice",
      },
      {
        title: "Opening Traps",
        href: "/learn/traps",
        icon: TriangleAlert,
        status: "available",
        description: "Verified traps, refutations, and training",
      },
      {
        title: "Middlegame",
        href: "/learn/middlegame",
        icon: Swords,
        status: "available",
        description: "Positional plans, strategy, tactics, and exercises",
      },
      {
        title: "Endgames",
        href: "/learn/endgames",
        icon: Castle,
        status: "available",
        description: "Essential endings, technique, and Stockfish drills",
      },
      {
        title: "My progress",
        href: "/learn/progress",
        icon: BarChart3,
        status: "available",
        description: "Middlegame and endgame completion and mastery",
      },
      {
        title: "Checkmate Patterns",
        href: "/learn/checkmate-patterns",
        icon: Crown,
        status: "available",
        description: "Mating patterns, verified demonstrations, and practice",
      },
      {
        title: "Chess Styles",
        href: "/learn/chess-styles",
        icon: Palette,
        status: "available",
        description: "Playing styles, annotated games, and assessment",
      },
      {
        title: "Personalized Coach",
        href: "/coach",
        icon: Target,
        status: "available",
        description: "Training recommendations from your real progress",
      },
      {
        title: "AI Assistant",
        href: "/assistant",
        icon: Sparkles,
        status: "available",
        description: "Optional contextual tutor — off by default",
      },
      {
        title: "Practice",
        href: "/learn/practice",
        icon: Bot,
        status: "available",
        description: "Play bots from 400 to 2800 Elo and train skills",
      },
    ],
  },
  {
    id: "play",
    label: "Play & compete",
    defaultOpen: true,
    items: [
      {
        title: "Puzzles",
        href: "/puzzles",
        icon: Puzzle,
        status: "available",
        description: "Puzzle academy, rating, and Rush",
      },
      {
        title: "Play a Friend",
        href: "/play/friend",
        icon: Users,
        status: "available",
        description: "Private rooms, real-time games, and friends",
      },
      {
        title: "Game History",
        href: "/play/friend/history",
        icon: History,
        status: "available",
        description: "Replay completed games and export PGN",
      },
      {
        title: "Analysis",
        href: "/analysis",
        icon: LineChart,
        status: "available",
        description: "Analyze positions and games with Stockfish",
      },
      {
        title: "Leaderboard",
        href: "/leaderboard",
        icon: Trophy,
        status: "available",
        description: "Global rankings for streaks, XP, puzzles, and wins",
      },
    ],
  },
  {
    id: "account",
    label: "Account",
    defaultOpen: true,
    items: [
      {
        title: "Profile",
        href: "/profile",
        icon: CircleUserRound,
        status: "available",
        description: "Your public profile and achievements",
      },
      {
        title: "Training stats",
        href: "/progress",
        icon: BarChart3,
        status: "available",
        description: "Streaks, XP, accuracy, and activity charts",
      },
      {
        title: "Settings",
        href: "/settings",
        icon: Settings,
        status: "available",
        description: "Profile, security, and preferences",
      },
    ],
  },
];

export const allNavItems: NavItem[] = [
  ...rootNavItems,
  ...navGroups.flatMap((group) => group.items),
];

export const routeLabels: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/learn": "Learn",
  "/learn/openings": "Openings",
  "/learn/openings/practice": "Practice",
  "/learn/openings/repertoire": "My Repertoire",
  "/learn/openings/explorer": "Variation Explorer",
  "/learn/traps": "Opening Traps",
  "/learn/middlegame": "Middlegame",
  "/learn/middlegame/practice": "Middlegame Practice",
  "/learn/endgames": "Endgames",
  "/learn/endgames/practice": "Endgame Practice",
  "/learn/progress": "Learning Progress",
  "/learn/checkmate-patterns": "Checkmate Patterns",
  "/learn/checkmate-patterns/practice": "Checkmate Practice",
  "/learn/chess-styles": "Chess Styles",
  "/learn/chess-styles/assessment": "Style Assessment",
  "/learn/chess-styles/profile": "My Style Profile",
  "/learn/practice": "Practice",
  "/puzzles": "Puzzles",
  "/puzzles/train": "Puzzle Trainer",
  "/puzzles/rush": "Puzzle Rush",
  "/puzzles/survival": "Survival",
  "/puzzles/themes": "Puzzle Themes",
  "/puzzles/mistakes": "Mistake Review",
  "/puzzles/history": "Puzzle History",
  "/puzzles/rating": "Puzzle Rating",
  "/play": "Play",
  "/play/friend": "Play a Friend",
  "/analysis": "Analysis",
  "/leaderboard": "Leaderboard",
  "/profile": "Profile",
  "/settings": "Settings",
  "/settings/profile": "Profile",
  "/settings/account": "Account",
  "/settings/preferences": "Preferences",
  "/settings/appearance": "Appearance",
  "/settings/privacy": "Privacy",
  "/settings/notifications": "Notifications",
  "/settings/ai": "AI Settings",
  "/settings/voice": "Voice Settings",
  "/progress": "Training Stats",
  "/play/friend/history": "Game History",
  "/play/friend/history/[id]": "Game Replay",
  "/play/friend/game/[id]": "Live Game",
  "/assistant": "AI Assistant",
  "/assistant/review": "Game Review",
  "/coach": "Personalized Coach",
  "/learn/checkmate-patterns/[slug]": "Checkmate Pattern",
  "/learn/chess-styles/[slug]": "Chess Style",
};

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/learn") return pathname === "/learn";
  if (href === "/settings") {
    return pathname === "/settings" || pathname.startsWith("/settings/");
  }
  if (href === "/profile") {
    return pathname === "/profile" || pathname.startsWith("/profile/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
