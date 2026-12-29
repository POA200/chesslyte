"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  History,
  LayoutDashboard,
  LineChart,
  Swords,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/puzzles", label: "Dashboard", icon: LayoutDashboard },
  { href: "/puzzles/train", label: "Trainer", icon: Swords },
  { href: "/puzzles/rush", label: "Puzzle Rush", icon: Timer },
  { href: "/puzzles/survival", label: "Survival", icon: AlertTriangle },
  { href: "/puzzles/themes", label: "Themes", icon: BookOpen },
  { href: "/puzzles/mistakes", label: "Mistakes", icon: AlertTriangle },
  { href: "/puzzles/history", label: "History", icon: History },
  { href: "/puzzles/rating", label: "Rating graph", icon: LineChart },
];

export function PuzzlesNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Puzzles section"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1"
    >
      {links.map((link) => {
        const Icon = link.icon;
        const active =
          link.href === "/puzzles"
            ? pathname === "/puzzles"
            : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
