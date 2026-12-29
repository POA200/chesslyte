import { BrandLogo } from "@/components/shared/brand-logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";

export function AppSidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[17rem] flex-col border-r border-sidebar-border bg-sidebar lg:flex">
      <div className="flex h-16 shrink-0 items-center px-5">
        <BrandLogo href="/dashboard" />
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-2">
        <SidebarNav />
      </div>
      <div className="shrink-0 border-t border-sidebar-border p-3">
        <div className="rounded-xl border border-sidebar-border bg-background/40 p-3">
          <p className="text-xs font-medium text-foreground">
            Openings, puzzles &amp; academies live
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Opening library, verified trap training, the real-dataset Puzzle
            Academy, and the Middlegame &amp; Endgame Academies are available.
            Modules marked “Planned” are on the way.
          </p>
        </div>
      </div>
    </aside>
  );
}
