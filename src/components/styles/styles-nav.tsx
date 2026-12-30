"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ClipboardCheck, UserRoundCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/learn/chess-styles", label: "Chess Styles", icon: BookOpen },
  {
    href: "/learn/chess-styles/assessment",
    label: "Style Assessment",
    icon: ClipboardCheck,
  },
  {
    href: "/learn/chess-styles/profile",
    label: "My Style Profile",
    icon: UserRoundCheck,
  },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/learn/chess-styles") {
    return (
      pathname === href ||
      (pathname.startsWith(`${href}/`) &&
        !pathname.startsWith("/learn/chess-styles/assessment") &&
        !pathname.startsWith("/learn/chess-styles/profile"))
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function StylesNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Chess Styles Academy sections"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1"
    >
      {links.map((link) => {
        const Icon = link.icon;
        const active = isActive(pathname, link.href);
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
