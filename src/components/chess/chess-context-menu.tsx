"use client";

import { useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export interface ChessWorkspacePanel {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  content: ReactNode;
}

export interface ChessContextMenuProps {
  panels: ChessWorkspacePanel[];
  title?: string;
  triggerLabel?: string;
  className?: string;
}

/**
 * Single contextual panel launcher. Only one panel/sheet can be open at a
 * time, keeping the board workspace clean and avoiding overlapping dialogs.
 */
export function ChessContextMenu({
  panels,
  title = "Workspace menu",
  triggerLabel,
  className,
}: ChessContextMenuProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = panels.find((panel) => panel.id === activeId) ?? null;

  if (panels.length === 0) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn("h-9 rounded-xl", className)}
            aria-label={triggerLabel ?? "Open workspace menu"}
          >
            <Menu className="size-4" aria-hidden="true" />
            {triggerLabel ? <span>{triggerLabel}</span> : null}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            {title}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {panels.map((panel) => (
            <DropdownMenuItem
              key={panel.id}
              onSelect={() => setActiveId(panel.id)}
              className="gap-2"
            >
              {panel.icon}
              <span>{panel.label}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Sheet
        open={active !== null}
        onOpenChange={(open) => {
          if (!open) setActiveId(null);
        }}
      >
        <SheetContent
          side="right"
          className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
        >
          <SheetHeader className="shrink-0 border-b border-border p-4 pr-12">
            <SheetTitle>{active?.label}</SheetTitle>
            {active?.description ? (
              <SheetDescription>{active.description}</SheetDescription>
            ) : null}
          </SheetHeader>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-4">
            {active?.content}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
