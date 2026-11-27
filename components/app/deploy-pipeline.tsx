import { Check, Loader2, FileText, Cpu, Package, ShieldCheck, Rocket, Wallet, Radio, ScanSearch, BadgeCheck, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export const stages: { key: string; label: string; icon: LucideIcon; log: string }[] = [
  { key: "draft", label: "Draft", icon: FileText, log: "Draft loaded from chat session" },
  { key: "compiling", label: "Compiling", icon: Cpu, log: "solc 0.8.24 · optimizer 200 runs" },
  { key: "compiled", label: "Compiled", icon: Package, log: "Bytecode 4.21 kB · ABI 18 entries" },
  { key: "safety", label: "Safety checks", icon: ShieldCheck, log: "14 / 14 gates passed · 0 warnings" },
  { key: "ready", label: "Ready to deploy", icon: Rocket, log: "Gas estimate 1,284,330 units" },
  { key: "wallet", label: "Wallet confirm", icon: Wallet, log: "Signature requested from 0x7aF3…19bE" },
  { key: "confirming", label: "Confirming tx", icon: Radio, log: "Waiting for receipt · 2 confirmations" },
  { key: "verifying", label: "Verifying on-chain", icon: ScanSearch, log: "receipt ✓ · getCode ✓ · owner() ✓" },
  { key: "verified", label: "Verified", icon: BadgeCheck, log: "Contract verified on explorer" },
];

/** current = index of the active stage; a stage before it is done. done=true marks everything complete. */
export function DeployPipeline({ current, done }: { current: number; done: boolean }) {
  const pct = done ? 100 : (current / (stages.length - 1)) * 100;
  return (
    <div className="glass rounded-3xl border p-7 md:p-8">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">Deploy flow</p>
        <p className="font-mono text-xs tabular-nums text-foreground">
          {done ? "Complete" : `Step ${current + 1} of ${stages.length}`} · <span className="text-primary">{Math.round(pct)}%</span>
        </p>
      </div>

      {/* Track */}
      <div className="relative mt-6 overflow-x-auto pb-3">
        <ol className="relative grid min-w-[760px] grid-cols-9">
          <div className="absolute left-[5.5%] right-[5.5%] top-5 h-0.5 rounded-full bg-border" />
          <div
            className="absolute left-[5.5%] top-5 h-0.5 rounded-full bg-gradient-primary shadow-[0_0_12px_var(--primary)] transition-[width] duration-700 ease-out"
            style={{ width: `calc(${pct / 100} * 89%)` }}
          />
          {stages.map((s, i) => {
            const isDone = done || i < current;
            const active = !done && i === current;
            return (
              <li key={s.key} className="relative flex flex-col items-center text-center">
                <span className={cn(
                  "relative z-10 grid size-10 place-items-center rounded-full border transition-all duration-500",
                  isDone && "border-primary bg-primary text-primary-foreground",
                  active && "scale-110 border-primary bg-background text-primary shadow-[0_0_0_6px_color-mix(in_oklab,var(--primary)_15%,transparent)]",
                  !isDone && !active && "border-border bg-background text-muted-foreground",
                )}>
                  {active && <span className="absolute inset-0 animate-ping rounded-full border border-primary/60" />}
                  {isDone ? <Check key="c" className="animate-pop size-4" strokeWidth={3} /> : active ? <Loader2 className="size-4 animate-spin" /> : <s.icon className="size-4" />}
                </span>
                <span className={cn("mt-2.5 px-1.5 text-[11px] leading-tight transition-colors", isDone || active ? "font-medium text-foreground" : "text-muted-foreground")}>{s.label}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Live log */}
      <div className="mt-5 rounded-2xl border border-ink-border bg-ink p-6 font-mono text-[12px] leading-6 text-ink-foreground">
        {stages.slice(0, done ? stages.length : current + 1).map((s, i) => {
          const finished = done || i < current;
          return (
            <div key={s.key} className="animate-fade-up grid grid-cols-[18px_120px_minmax(0,1fr)] gap-3">
              <span>{finished ? <Check className="mt-1.5 size-3 text-success" /> : <Loader2 className="mt-1.5 size-3 animate-spin text-primary" />}</span>
              <span className="text-ink-muted">{s.key}</span>
              <span className={cn("truncate", !finished && "text-primary")}>{finished ? s.log : `${s.label}…`}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
