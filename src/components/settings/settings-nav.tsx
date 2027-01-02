"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CircleUserRound,
  Bell,
  Monitor,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Volume2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const sections = [
  { href: "/settings/profile", label: "Profile", icon: CircleUserRound },
  { href: "/settings/account", label: "Account", icon: ShieldCheck },
  {
    href: "/settings/preferences",
    label: "Preferences",
    icon: SlidersHorizontal,
  },
  { href: "/settings/appearance", label: "Appearance", icon: Monitor },
  { href: "/settings/privacy", label: "Privacy", icon: ShieldCheck },
  { href: "/settings/notifications", label: "Notifications", icon: Bell },
  { href: "/settings/ai", label: "AI", icon: Sparkles },
  { href: "/settings/voice", label: "Voice", icon: Volume2 },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Settings sections">
      <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
        {sections.map((section) => {
          const active =
            pathname === section.href ||
            pathname.startsWith(`${section.href}/`);

          return (
            <li key={section.href} className="shrink-0 lg:shrink">
              <Link
                href={section.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <section.icon className="size-4" aria-hidden="true" />
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
