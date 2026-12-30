"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Dumbbell } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/learn/checkmate-patterns", label: "Checkmate Academy", icon: BookOpen },
  {
    href: "/learn/checkmate-patterns/practice",
    label: "Checkmate Practice",
    icon: Dumbbell,
  },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/learn/checkmate-patterns") {
    return (
      pathname === href ||
      (pathname.startsWith(`${href}/`) &&
        !pathname.startsWith("/learn/checkmate-patterns/practice"))
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function CheckmateNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Checkmate Academy sections"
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
