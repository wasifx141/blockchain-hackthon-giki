/**
 * Build live ink-terminal lines for the deploy pipeline header.
 */

import { preReviewGatesPass } from "@/lib/deploy/preflight";
import type {
  DeployArtifacts,
  DeployFlowError,
  DeployFlowStep,
  DeployGateResult,
} from "@/lib/deploy/types";

export type DeployPipelineLog = {
  key: string;
  /** Short mono label in the terminal (e.g. "compiling"). */
  label: string;
  message: string;
  state: "done" | "active" | "error";
};

function shortHash(value: string, size = 6): string {
  if (value.length <= size * 2 + 2) return value;
  return `${value.slice(0, size + 2)}…${value.slice(-size)}`;
}

type BuildPipelineLogsInput = {
  step: DeployFlowStep;
  draftSummary?: string | null;
  hasDraft: boolean;
  contractName: string;
  artifacts: DeployArtifacts | null;
  artifactsCurrent: boolean;
  gates: DeployGateResult[];
  simulation: {
    status: string;
    estimatedFeeLabel?: string;
  };
  deployTxHash?: string | null;
  flowError: DeployFlowError | null;
  verifiedAddress?: string | null;
};

export function buildPipelineLogs(
  input: BuildPipelineLogsInput,
): DeployPipelineLog[] {
  const {
    step,
    draftSummary,
    hasDraft,
    contractName,
    artifacts,
    artifactsCurrent,
    gates,
    simulation,
    deployTxHash,
    flowError,
    verifiedAddress,
  } = input;

  const lines: DeployPipelineLog[] = [];
  const failed = step === "failed";

  lines.push({
    key: "draft",
    label: "draft",
    message: hasDraft
      ? draftSummary?.trim()
        ? `Draft loaded · ${draftSummary.trim().slice(0, 48)}`
        : `Draft ready · ${contractName || "unnamed"}`
      : contractName.trim()
        ? `Manual draft · ${contractName}`
        : "Awaiting Solidity source",
    state:
      failed && !artifacts
        ? "error"
        : step !== "draft"
          ? "done"
          : "active",
  });

  const showCompile =
    step === "compiling" ||
    step === "compiled" ||
    Boolean(artifacts) ||
    (failed && !artifacts) ||
    [
      "gating",
      "ready",
      "deploying",
      "confirming",
      "verifying",
      "success",
    ].includes(step);

  if (showCompile) {
    const compileActive = step === "compiling";
    const compileFailed =
      failed &&
      !artifacts &&
      (flowError?.code === "COMPILE_FAILED" ||
        flowError?.code === "UNSUPPORTED_CHAIN");
    lines.push({
      key: "compiling",
      label: "compiling",
      message: compileActive
        ? "solc via POST /api/compile…"
        : compileFailed
          ? flowError?.message?.slice(0, 72) || "Compile failed"
          : artifacts
            ? `${artifacts.compiler.version} · optimizer ${artifacts.compiler.optimizer.runs} runs`
            : "Compile queued",
      state: compileActive
        ? "active"
        : compileFailed
          ? "error"
          : artifacts
            ? "done"
            : "active",
    });
  }

  if (artifacts && artifactsCurrent) {
    const abiLen = Array.isArray(artifacts.abi) ? artifacts.abi.length : 0;
    lines.push({
      key: "compiled",
      label: "compiled",
      message: `${artifacts.contractName} · ${artifacts.deployHints.estimatedBytecodeSize} B · ABI ${abiLen}`,
      state: step === "compiled" || step === "compiling" ? "active" : "done",
    });
  }

  const pastCompile = [
    "gating",
    "ready",
    "deploying",
    "confirming",
    "verifying",
    "success",
    "failed",
  ].includes(step);

  if (artifacts && artifactsCurrent && pastCompile) {
    const preReview = gates.filter((g) => g.id !== "immutableAck");
    const passed = preReview.filter((g) => g.ok).length;
    const total = preReview.length;
    const gatesOk = preReviewGatesPass(gates);
    const gatingActive = step === "gating";
    lines.push({
      key: "gating",
      label: "safety",
      message: gatingActive
        ? simulation.status === "running"
          ? "Simulating deploy…"
          : gatesOk
            ? `${passed} / ${total} gates passed`
            : `${passed} / ${total} gates · checking`
        : `${passed} / ${total} gates ${gatesOk ? "passed" : "blocked"}`,
      state: gatingActive
        ? gatesOk
          ? "done"
          : "active"
        : gatesOk
          ? "done"
          : failed && !deployTxHash
            ? "error"
            : "active",
    });
  }

  if (
    artifacts &&
    (step === "ready" ||
      step === "deploying" ||
      step === "confirming" ||
      step === "verifying" ||
      step === "success" ||
      (failed && Boolean(artifacts) && !deployTxHash))
  ) {
    lines.push({
      key: "ready",
      label: "ready",
      message:
        simulation.status === "ok" && simulation.estimatedFeeLabel
          ? `Gas estimate ${simulation.estimatedFeeLabel}`
          : "Ready for wallet confirm",
      state:
        step === "ready"
          ? "active"
          : failed && !deployTxHash
            ? "error"
            : "done",
    });
  }

  if (
    step === "deploying" ||
    step === "confirming" ||
    step === "verifying" ||
    step === "success" ||
    (failed && Boolean(deployTxHash))
  ) {
    lines.push({
      key: "deploying",
      label: "wallet",
      message:
        step === "deploying"
          ? "Signature requested — confirm in wallet"
          : deployTxHash
            ? `Tx submitted ${shortHash(deployTxHash)}`
            : "Waiting for wallet",
      state: step === "deploying" ? "active" : "done",
    });
  }

  if (
    step === "confirming" ||
    step === "verifying" ||
    step === "success" ||
    (failed && Boolean(deployTxHash))
  ) {
    lines.push({
      key: "confirming",
      label: "confirming",
      message:
        step === "confirming"
          ? "Waiting for receipt…"
          : deployTxHash
            ? `Receipt for ${shortHash(deployTxHash)}`
            : "Confirming…",
      state:
        step === "confirming"
          ? "active"
          : failed
            ? "error"
            : "done",
    });
  }

  if (step === "verifying" || step === "success" || (failed && Boolean(deployTxHash))) {
    lines.push({
      key: "verifying",
      label: "verifying",
      message:
        step === "verifying"
          ? "receipt · getCode · owner()…"
          : failed
            ? flowError?.message?.slice(0, 72) || "Verification failed"
            : "receipt ✓ · getCode ✓ · owner() ✓",
      state: step === "verifying" ? "active" : failed ? "error" : "done",
    });
  }

  if (step === "success") {
    lines.push({
      key: "success",
      label: "verified",
      message: verifiedAddress
        ? `Live at ${shortHash(verifiedAddress, 4)}`
        : "Contract verified and saved",
      state: "done",
    });
  }

  if (failed && flowError && lines[lines.length - 1]?.state !== "error") {
    lines.push({
      key: "error",
      label: "error",
      message: `${flowError.code} — ${flowError.message.slice(0, 64)}`,
      state: "error",
    });
  }

  return lines;
}
