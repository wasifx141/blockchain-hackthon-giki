"use client";

/**
 * Compact step indicator for the Phase 5 deploy wizard.
 */
import {
  DEPLOY_FLOW_STEP_LABELS,
  type DeployFlowStep,
} from "@/lib/deploy/types";

const VISIBLE_STEPS: DeployFlowStep[] = [
  "draft",
  "compiling",
  "compiled",
  "gating",
  "ready",
  "deploying",
  "confirming",
  "verifying",
  "success",
];

type DeployFlowStepperProps = {
  step: DeployFlowStep;
};

function stepIndex(step: DeployFlowStep): number {
  if (step === "failed") {
    return -1;
  }
  return VISIBLE_STEPS.indexOf(step);
}

export function DeployFlowStepper({ step }: DeployFlowStepperProps) {
  const current = stepIndex(step);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        Deploy flow
        {step === "failed" ? (
          <span className="ml-2 normal-case tracking-normal text-red-600 dark:text-red-400">
            — {DEPLOY_FLOW_STEP_LABELS.failed}
          </span>
        ) : null}
      </p>
      <ol className="flex flex-wrap gap-1.5">
        {VISIBLE_STEPS.map((id, index) => {
          const active = id === step;
          const done = current > index;
          return (
            <li
              key={id}
              className={
                active
                  ? "rounded-md bg-zinc-900 px-2 py-1 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : done
                    ? "rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-200"
                    : "rounded-md bg-zinc-200/70 px-2 py-1 text-xs text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
              }
            >
              {DEPLOY_FLOW_STEP_LABELS[id]}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
