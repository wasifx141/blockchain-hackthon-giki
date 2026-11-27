/**
 * Deploy wizard state machine + typed error codes (Phase 5 gated flow).
 * Success is only valid after post-deploy verification (receipt + getCode + owner).
 */

import type { Abi } from "@/lib/pipeline/types";
import type { CompileSuccessResponse } from "@/lib/pipeline/types";

/**
 * Ordered flow steps. UI must not treat `success` as reached unless
 * post-deploy checks passed and POST /api/deployments succeeded.
 */
export type DeployFlowStep =
  | "draft"
  | "compiling"
  | "compiled"
  | "gating"
  | "ready"
  | "deploying"
  | "confirming"
  | "verifying"
  | "success"
  | "failed";

export const DEPLOY_FLOW_STEP_ORDER: readonly DeployFlowStep[] = [
  "draft",
  "compiling",
  "compiled",
  "gating",
  "ready",
  "deploying",
  "confirming",
  "verifying",
  "success",
] as const;

/** Human labels for the step indicator. */
export const DEPLOY_FLOW_STEP_LABELS: Record<DeployFlowStep, string> = {
  draft: "Draft",
  compiling: "Compiling",
  compiled: "Compiled",
  gating: "Safety checks",
  ready: "Ready to deploy",
  deploying: "Wallet confirm",
  confirming: "Confirming tx",
  verifying: "Verifying on-chain",
  success: "Verified",
  failed: "Failed",
};

export type DeployErrorCode =
  | "WALLET_DISCONNECTED"
  | "WRONG_CHAIN"
  | "MAINNET_LOCKED"
  | "UNSUPPORTED_CHAIN"
  | "SIMULATION_REVERT"
  | "INSUFFICIENT_GAS"
  | "MISSING_CONSTRUCTOR_ARGS"
  | "IMMUTABLE_ACK_REQUIRED"
  | "USER_REJECTED"
  | "TX_FAILED"
  | "EMPTY_BYTECODE"
  | "OWNER_MISMATCH"
  | "COMPILE_FAILED"
  | "NO_DRAFT"
  | "DB_ERROR"
  | "INTERNAL_ERROR";

export type DeployFlowError = {
  code: DeployErrorCode;
  message: string;
  details?: string[];
  /**
   * Underlying pipeline / provider code (e.g. COMPILATION_FAILED).
   * Used for Fix-in-chat feedback without losing the flow-level code.
   */
  causeCode?: string;
};

/** Pre-deploy gate ids — all must pass before the wallet popup can open. */
export type DeployGateId =
  | "wallet"
  | "chain"
  | "mainnetRisk"
  | "simulation"
  | "balance"
  | "immutableAck"
  | "constructorArgs";

export type DeployGateResult = {
  id: DeployGateId;
  ok: boolean;
  message?: string;
};

export type DeployArtifacts = Pick<
  CompileSuccessResponse,
  | "abi"
  | "bytecode"
  | "deployedBytecode"
  | "contractName"
  | "chainId"
  | "compiler"
  | "warnings"
  | "deployHints"
>;

/** Snapshot shown on the review screen and stored after verified success. */
export type DeployReviewSnapshot = {
  contractName: string;
  chainId: number;
  networkName: string;
  ownerAddress: string;
  summary: string;
  estimatedGasFeeWei?: string;
  estimatedGasFeeLabel?: string;
};

export type VerifiedDeployment = {
  address: string;
  txHash: string;
  chainId: number;
  contractName: string;
  abi: Abi;
  summary?: string;
  /** Connected wallet confirmed via owner() after deploy. */
  ownerAddress: string;
};

/** Steps where compiled artifacts are still considered valid. */
export function hasCompileArtifacts(step: DeployFlowStep): boolean {
  return (
    step === "compiled" ||
    step === "gating" ||
    step === "ready" ||
    step === "deploying" ||
    step === "confirming" ||
    step === "verifying" ||
    step === "success"
  );
}

/** True when the UI may show the final Deploy Contract control. */
export function isDeployButtonStep(step: DeployFlowStep): boolean {
  return step === "ready";
}
