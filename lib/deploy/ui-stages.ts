/**
 * UI stage map for the horizontal deploy wizard carousel.
 * Flow steps stay fine-grained; stages group them into one-viewport panels.
 */

import type { DeployFlowStep } from "@/lib/deploy/types";

export type DeployUiStage =
  | "draft"
  | "compile"
  | "gates"
  | "review"
  | "progress"
  | "done";

export const DEPLOY_UI_STAGE_ORDER: readonly DeployUiStage[] = [
  "draft",
  "compile",
  "gates",
  "review",
  "progress",
  "done",
] as const;

export const DEPLOY_UI_STAGE_LABELS: Record<DeployUiStage, string> = {
  draft: "Draft",
  compile: "Compile",
  gates: "Safety checks",
  review: "Review",
  progress: "Deploying",
  done: "Verified",
};

export type StageFromStepOptions = {
  /** True when compiled artifacts are still held in the wizard. */
  hasArtifacts?: boolean;
};

/**
 * Map a state-machine step onto a carousel stage.
 * `failed` lands on compile (no artifacts) or done (post-compile failure).
 */
export function stageFromFlowStep(
  step: DeployFlowStep,
  opts: StageFromStepOptions = {},
): DeployUiStage {
  switch (step) {
    case "draft":
      return "draft";
    case "compiling":
    case "compiled":
      return "compile";
    case "gating":
      return "gates";
    case "ready":
      return "review";
    case "deploying":
    case "confirming":
    case "verifying":
      return "progress";
    case "success":
      return "done";
    case "failed":
      return opts.hasArtifacts ? "done" : "compile";
    default: {
      const _exhaustive: never = step;
      return _exhaustive;
    }
  }
}

export function stageIndex(stage: DeployUiStage): number {
  return DEPLOY_UI_STAGE_ORDER.indexOf(stage);
}

/**
 * Slide direction for framer-motion: `1` = forward (enter from right),
 * `-1` = back (enter from left).
 */
export function slideDirection(
  from: DeployUiStage,
  to: DeployUiStage,
): 1 | -1 {
  const fromIdx = stageIndex(from);
  const toIdx = stageIndex(to);
  if (toIdx === fromIdx) return 1;
  return toIdx > fromIdx ? 1 : -1;
}
