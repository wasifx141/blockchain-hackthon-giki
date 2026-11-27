import { chainById, type ChainId } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

const tone: Record<string, string> = {
  "chart-1": "bg-chart-1/10 text-chart-1 ring-chart-1/20",
  primary: "bg-primary/10 text-primary ring-primary/20",
  "chart-2": "bg-chart-2/15 text-chart-2 ring-chart-2/25",
  destructive: "bg-destructive/10 text-destructive ring-destructive/20",
  "chart-5": "bg-chart-5/10 text-chart-5 ring-chart-5/20",
  warning: "bg-warning/15 text-warning ring-warning/25",
};

export function ChainIcon({ chain, size = "md", className }: { chain: ChainId; size?: "sm" | "md" | "lg"; className?: string }) {
  const c = chainById(chain);
  const s = size === "sm" ? "size-5 text-[8px]" : size === "lg" ? "size-10 text-[11px]" : "size-7 text-[9px]";
  return (
    <span
      title={c.name}
      className={cn("inline-grid shrink-0 place-items-center rounded-full font-semibold ring-1 ring-inset", s, tone[c.color] ?? tone["primary"], className)}
    >
      {c.short.slice(0, 3)}
    </span>
  );
}

export function ChainLabel({ chain }: { chain: ChainId }) {
  return (
    <span className="inline-flex items-center gap-3 text-sm text-foreground">
      <ChainIcon chain={chain} size="sm" />
      {chainById(chain).name}
    </span>
  );
}
