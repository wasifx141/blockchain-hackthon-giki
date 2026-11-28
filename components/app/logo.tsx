import { cn } from "@/lib/utils";

/**
 * Faceted "A" monogram, in the spirit of a chrome arrowhead-style A mark:
 * two angular legs with a thin highlight sliver, a darker accent chip at
 * the crossbar, and a separate facet low on the left. Sits on the site's
 * own amber gradient tile rather than a black one.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-primary shadow-button", className)}>
      <svg viewBox="0 0 32 32" className="size-5" aria-hidden>
        <path d="M16 3 25 29 20 29 16 17 12 29 7 29Z" fill="currentColor" className="text-primary-foreground" />
        <path d="M16 3 19.5 13 16.5 13Z" fill="currentColor" className="text-primary-foreground/55" />
        <path d="M13.5 18 18 18 15.5 22.5Z" fill="currentColor" className="text-ink" />
        <path d="M9 24 13 24 11 29 8 29Z" fill="currentColor" className="text-primary-foreground/25" />
      </svg>
    </span>
  );
}

export function Logo({ className, hideText }: { className?: string; hideText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-3.5", className)}>
      <LogoMark />
      {!hideText && <span className="text-[15px] font-semibold tracking-tight text-foreground">AvaCore</span>}
    </span>
  );
}
