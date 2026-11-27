import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({ icon: Icon, title, description, action, tone = "default", className }: {
  icon: LucideIcon; title: string; description: string; action?: ReactNode; tone?: "default" | "error"; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 px-8 py-20 text-center", className)}>
      <span className={cn("grid size-11 place-items-center rounded-xl ring-1 ring-inset", tone === "error" ? "bg-destructive/10 text-destructive ring-destructive/20" : "bg-primary-soft text-primary ring-primary/15")}>
        <Icon className="size-5" />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
