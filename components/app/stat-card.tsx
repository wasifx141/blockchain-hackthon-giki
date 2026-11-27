import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatCard({ label, value, delta, icon: Icon, positive = true, delay = 0, spark = [3, 5, 4, 7, 6, 8, 9] }: {
  label: string; value: string; delta: string; icon: LucideIcon; positive?: boolean; delay?: number; spark?: number[];
}) {
  const max = Math.max(...spark);
  return (
    <div className="group animate-fade-up glass relative rounded-2xl border p-7 transition-all hover:-translate-y-0.5 hover:shadow-elevated" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between">
        <span className="eyebrow">{label}</span>
        <Icon className="size-4 text-muted-foreground transition-colors group-hover:text-primary" strokeWidth={1.5} />
      </div>
      <div className="mt-5 flex items-end justify-between gap-6">
        <div className="font-display text-4xl leading-none text-foreground tabular-nums">{value}</div>
        <div className="flex h-8 items-end gap-0.5" aria-hidden>
          {spark.map((v, i) => (
            <span key={i} className={cn("w-1 rounded-[1px]", i === spark.length - 1 ? "bg-primary" : "bg-primary/20")} style={{ height: `${(v / max) * 100}%` }} />
          ))}
        </div>
      </div>
      <div className={cn("mt-3 inline-flex items-center gap-1.5 font-mono text-[11px]", positive ? "text-success" : "text-destructive")}>
        {positive ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
        {delta} <span className="text-muted-foreground">/ 7d</span>
      </div>
    </div>
  );
}
