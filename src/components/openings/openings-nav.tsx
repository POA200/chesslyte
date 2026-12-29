"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Dumbbell, Library, ListTree, Target } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/learn/openings", label: "Library", icon: Library },
  { href: "/learn/openings/explorer", label: "Variation explorer", icon: ListTree },
  { href: "/learn/openings/practice", label: "Practice", icon: Dumbbell },
  { href: "/learn/openings/repertoire", label: "My repertoire", icon: BookOpen },
  { href: "/learn/traps", label: "Opening traps", icon: Target },
];

export function OpeningsNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Openings section"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1"
    >
      {links.map((link) => {
        const Icon = link.icon;
        const active =
          link.href === "/learn/openings"
            ? pathname === "/learn/openings"
            : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
