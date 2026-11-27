import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-primary shadow-button", className)}>
      <svg viewBox="0 0 32 32" className="size-5" aria-hidden>
        <path d="M9 20.5 16 8l7 12.5-7-3.5-7 3.5Z" fill="currentColor" className="text-primary-foreground" />
        <path d="m16 17 7 3.5L16 24l-7-3.5L16 17Z" fill="currentColor" className="text-primary-foreground/60" />
      </svg>
    </span>
  );
}

export function Logo({ className, hideText }: { className?: string; hideText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-3.5", className)}>
      <LogoMark />
      {!hideText && <span className="text-[15px] font-semibold tracking-tight text-foreground">ChainPilot</span>}
    </span>
  );
}
