import { CircleAlert, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface FormMessageProps {
  tone?: "error" | "success";
  message?: string | null;
  className?: string;
}

export function FormMessage({
  tone = "error",
  message,
  className,
}: FormMessageProps) {
  if (!message) return null;

  const isError = tone === "error";
  const Icon = isError ? CircleAlert : CircleCheck;

  return (
    <div
      role={isError ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm leading-relaxed",
        isError
          ? "border-destructive/25 bg-destructive/5 text-destructive"
          : "border-success/25 bg-success-soft text-success",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="text-pretty">{message}</p>
    </div>
  );
}
