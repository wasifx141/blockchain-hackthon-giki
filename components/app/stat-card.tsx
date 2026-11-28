import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  delta,
  icon: Icon,
  positive = true,
  delay = 0,
  spark,
  periodLabel,
  trend = "up",
}: {
  label: string;
  value: string;
  delta: string;
  icon: LucideIcon;
  positive?: boolean;
  delay?: number;
  /** Omit or pass empty to hide the sparkline (no fake defaults). */
  spark?: number[];
  /** e.g. "7d" / "30d". Omit to hide the period suffix. */
  periodLabel?: string;
  /** Neutral skips the up/down arrow (e.g. empty gas state). */
  trend?: "up" | "down" | "neutral";
}) {
  const showSpark = Boolean(spark && spark.length > 0);
  const max = showSpark ? Math.max(...spark!, 1) : 1;
  const tone =
    trend === "neutral"
      ? "text-muted-foreground"
      : positive
        ? "text-success"
        : "text-destructive";

  return (
    <div
      className="group animate-fade-up glass relative rounded-2xl border p-7 transition-all hover:-translate-y-0.5 hover:shadow-elevated"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center justify-between">
        <span className="eyebrow">{label}</span>
        <Icon
          className="size-4 text-muted-foreground transition-colors group-hover:text-primary"
          strokeWidth={1.5}
        />
      </div>
      <div className="mt-5 flex items-end justify-between gap-6">
        <div className="font-display text-4xl leading-none text-foreground tabular-nums">
          {value}
        </div>
        {showSpark ? (
          <div className="flex h-8 items-end gap-0.5" aria-hidden>
            {spark!.map((v, i) => (
              <span
                key={i}
                className={cn(
                  "w-1 rounded-[1px]",
                  i === spark!.length - 1 ? "bg-primary" : "bg-primary/20",
                )}
                style={{ height: `${Math.max((v / max) * 100, 8)}%` }}
              />
            ))}
          </div>
        ) : null}
      </div>
      <div
        className={cn(
          "mt-3 inline-flex items-center gap-1.5 font-mono text-[13px]",
          tone,
        )}
      >
        {trend === "up" ? (
          <ArrowUpRight className="size-3" />
        ) : trend === "down" ? (
          <ArrowDownRight className="size-3" />
        ) : null}
        {delta}
        {periodLabel ? (
          <span className="text-muted-foreground">/ {periodLabel}</span>
        ) : null}
      </div>
    </div>
  );
}
