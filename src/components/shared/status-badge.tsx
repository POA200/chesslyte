import { Badge } from "@/components/ui/badge";
import { MODULE_STATUS_LABELS, type ModuleStatus } from "@/modules/types";
import { cn } from "@/lib/utils";

const statusStyles: Record<ModuleStatus, string> = {
  available: "border-success/25 bg-success-soft text-success",
  "in-development":
    "border-highlight/30 bg-highlight-soft text-highlight-foreground dark:text-highlight",
  planned: "border-border bg-muted text-muted-foreground",
};

export function ModuleStatusBadge({
  status,
  className,
}: {
  status: ModuleStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full px-2 py-0.5 text-[0.7rem] font-medium",
        statusStyles[status],
        className,
      )}
    >
      {MODULE_STATUS_LABELS[status]}
    </Badge>
  );
}
