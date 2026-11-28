"use client";

/**
 * Live deploy flow track + ink terminal log, bound to real DeployFlowStep.
 */
import {
  BadgeCheck,
  Check,
  Cpu,
  FileText,
  Loader2,
  Package,
  Radio,
  Rocket,
  ScanSearch,
  ShieldCheck,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";

import type { DeployPipelineLog } from "@/lib/deploy/pipeline-logs";
import {
  DEPLOY_FLOW_STEP_LABELS,
  DEPLOY_FLOW_STEP_ORDER,
  type DeployFlowStep,
} from "@/lib/deploy/types";
import { cn } from "@/lib/utils";

export type { DeployPipelineLog };

const PIPELINE_ICONS: Record<
  Exclude<DeployFlowStep, "failed">,
  LucideIcon
> = {
  draft: FileText,
  compiling: Cpu,
  compiled: Package,
  gating: ShieldCheck,
  ready: Rocket,
  deploying: Wallet,
  confirming: Radio,
  verifying: ScanSearch,
  success: BadgeCheck,
};

const TRACK_STEPS = DEPLOY_FLOW_STEP_ORDER;

export function pipelineTrackIndex(
  step: DeployFlowStep,
  opts: { hasArtifacts?: boolean; hasTxHash?: boolean } = {},
): number {
  if (step === "success") {
    return TRACK_STEPS.length - 1;
  }
  if (step === "failed") {
    if (!opts.hasArtifacts) {
      return TRACK_STEPS.indexOf("compiling");
    }
    if (opts.hasTxHash) {
      return TRACK_STEPS.indexOf("verifying");
    }
    return TRACK_STEPS.indexOf("ready");
  }
  return TRACK_STEPS.indexOf(step);
}

type DeployPipelineProps = {
  step: DeployFlowStep;
  /** Real terminal lines for reached steps. */
  logs: DeployPipelineLog[];
  hasArtifacts?: boolean;
  hasTxHash?: boolean;
  className?: string;
  /** Hide the ink log to save vertical space (e.g. gates stage). */
  compact?: boolean;
};

export function DeployPipeline({
  step,
  logs,
  hasArtifacts,
  hasTxHash,
  className,
  compact = false,
}: DeployPipelineProps) {
  const failed = step === "failed";
  const done = step === "success";
  const current = pipelineTrackIndex(step, { hasArtifacts, hasTxHash });
  const pct = done
    ? 100
    : Math.max(0, (current / (TRACK_STEPS.length - 1)) * 100);

  return (
    <div
      className={cn(
        "glass rounded-3xl border shadow-soft",
        compact ? "p-4 md:p-5" : "p-5 md:p-7",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground">Deploy flow</p>
        <p className="font-mono text-xs tabular-nums text-foreground">
          {failed ? (
            <span className="text-destructive">Failed</span>
          ) : done ? (
            "Complete"
          ) : (
            <>
              Step {current + 1} of {TRACK_STEPS.length}
            </>
          )}
          {" · "}
          <span className={cn(failed ? "text-destructive" : "text-primary")}>
            {Math.round(pct)}%
          </span>
        </p>
      </div>

      <div
        className={cn(
          // overflow-x-auto also clips vertically — pad for active ring + scale
          "relative overflow-x-auto",
          compact ? "mt-3 pt-2 pb-1" : "mt-5 pt-3 pb-2",
        )}
      >
        <ol className="relative grid min-w-[720px] grid-cols-9">
          <div
            className={cn(
              "absolute right-[5.5%] left-[5.5%] h-0.5 rounded-full bg-border",
              compact ? "top-4" : "top-5",
            )}
          />
          <div
            className={cn(
              "absolute left-[5.5%] h-0.5 rounded-full transition-[width] duration-700 ease-out",
              compact ? "top-4" : "top-5",
              failed
                ? "bg-destructive shadow-[0_0_12px_var(--destructive)]"
                : "bg-gradient-primary shadow-[0_0_12px_var(--primary)]",
            )}
            style={{ width: `calc(${pct / 100} * 89%)` }}
          />
          {TRACK_STEPS.map((id, i) => {
            if (id === "failed") return null;
            const Icon = PIPELINE_ICONS[id];
            const isDone = done || (!failed && i < current);
            const active = !done && i === current;
            const isFailNode = failed && active;
            return (
              <li
                key={id}
                className="relative flex flex-col items-center text-center"
              >
                <span
                  className={cn(
                    "relative z-10 grid place-items-center rounded-full border transition-all duration-500",
                    compact ? "size-8" : "size-9 md:size-10",
                    isDone &&
                      "border-primary bg-primary text-primary-foreground",
                    active &&
                      !isFailNode &&
                      "scale-110 border-primary bg-background text-primary shadow-[0_0_0_6px_color-mix(in_oklab,var(--primary)_15%,transparent)]",
                    isFailNode &&
                      "scale-110 border-destructive bg-background text-destructive shadow-[0_0_0_6px_color-mix(in_oklab,var(--destructive)_18%,transparent)]",
                    !isDone &&
                      !active &&
                      "border-border bg-background text-muted-foreground",
                  )}
                >
                  {active && !isFailNode ? (
                    <span className="absolute inset-0 animate-ping rounded-full border border-primary/60" />
                  ) : null}
                  {isFailNode ? (
                    <X className="size-3.5" strokeWidth={3} />
                  ) : isDone ? (
                    <Check className="animate-pop size-3.5" strokeWidth={3} />
                  ) : active ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Icon className="size-3.5" />
                  )}
                </span>
                {!compact ? (
                  <span
                    className={cn(
                      "mt-2 px-1 text-[10px] leading-tight transition-colors md:text-[11px]",
                      isDone || active
                        ? "font-medium text-foreground"
                        : "text-muted-foreground",
                      isFailNode && "text-destructive",
                    )}
                  >
                    {DEPLOY_FLOW_STEP_LABELS[id]}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      {!compact ? (
        <div className="mt-4 max-h-28 overflow-y-auto rounded-2xl border border-ink-border bg-ink p-4 font-mono text-[11px] leading-5 text-ink-foreground md:text-[12px] md:leading-6">
          {logs.length === 0 ? (
            <p className="text-ink-muted">Waiting for draft…</p>
          ) : (
            logs.map((line) => (
              <div
                key={`${line.key}-${line.message}`}
                className="animate-fade-up grid grid-cols-[18px_100px_minmax(0,1fr)] gap-2 md:grid-cols-[18px_120px_minmax(0,1fr)] md:gap-3"
              >
                <span>
                  {line.state === "done" ? (
                    <Check className="mt-1 size-3 text-success" />
                  ) : line.state === "error" ? (
                    <X className="mt-1 size-3 text-destructive" />
                  ) : (
                    <Loader2 className="mt-1 size-3 animate-spin text-primary" />
                  )}
                </span>
                <span className="truncate text-ink-muted">{line.label}</span>
                <span
                  className={cn(
                    "truncate",
                    line.state === "active" && "text-primary",
                    line.state === "error" && "text-destructive",
                  )}
                >
                  {line.message}
                </span>
              </div>
            ))
          )}
        </div>
      ) : (
        <p className="mt-3 truncate font-mono text-[11px] text-muted-foreground">
          {logs[logs.length - 1]?.message ?? DEPLOY_FLOW_STEP_LABELS[TRACK_STEPS[current] ?? "draft"]}
        </p>
      )}
    </div>
  );
}
