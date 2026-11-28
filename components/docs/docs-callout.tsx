import { AlertTriangle, Info, Lightbulb } from "lucide-react";
import { RichText } from "@/components/docs/rich-text";
import { cn } from "@/lib/utils";

export type DocsCalloutTone = "info" | "warn" | "tip";

const TONE: Record<
  DocsCalloutTone,
  {
    label: string;
    Icon: typeof Info;
    wrap: string;
    icon: string;
    labelClass: string;
  }
> = {
  info: {
    label: "Info",
    Icon: Info,
    wrap: "border-border/80 bg-primary-soft/40",
    icon: "text-primary",
    labelClass: "text-primary",
  },
  warn: {
    label: "Warning",
    Icon: AlertTriangle,
    wrap: "border-warning/25 bg-warning-soft",
    icon: "text-warning",
    labelClass: "text-warning",
  },
  tip: {
    label: "Tip",
    Icon: Lightbulb,
    wrap: "border-success/25 bg-success-soft",
    icon: "text-success",
    labelClass: "text-success",
  },
};

export function DocsCallout({
  tone,
  text,
}: {
  tone: DocsCalloutTone;
  text: string;
}) {
  const config = TONE[tone] ?? TONE.info;
  const { Icon } = config;

  return (
    <aside
      className={cn(
        "flex gap-3.5 rounded-2xl border px-5 py-4 text-[15px] leading-6 text-foreground/90",
        config.wrap,
      )}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", config.icon)} aria-hidden />
      <div className="min-w-0 space-y-1">
        <p
          className={cn(
            "text-[11px] font-semibold tracking-[0.08em] uppercase",
            config.labelClass,
          )}
        >
          {config.label}
        </p>
        <p className="text-muted-foreground">
          <RichText text={text} />
        </p>
      </div>
    </aside>
  );
}
