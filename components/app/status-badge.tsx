import type { DeploymentStatus } from "@/lib/deployments/types";
import { cn } from "@/lib/utils";

const styles: Record<DeploymentStatus, { label: string; cls: string; dot: string }> = {
  active: { label: "Active", cls: "bg-success-soft text-success ring-success/20", dot: "bg-success" },
  paused: { label: "Paused", cls: "bg-warning-soft text-warning ring-warning/25", dot: "bg-warning" },
  archived: { label: "Archived", cls: "bg-muted text-muted-foreground ring-border", dot: "bg-muted-foreground/60" },
};

export function StatusBadge({ status, className }: { status: DeploymentStatus; className?: string }) {
  const s = styles[status];
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-full px-3 py-0.5 text-xs font-medium ring-1 ring-inset", s.cls, className)}>
      <span className={cn("size-1.5 rounded-full", s.dot, status === "active" && "animate-pulse")} />
      {s.label}
    </span>
  );
}
