/**
 * Prepare a locked /deploy draft for the same Solidity on another chain.
 * Does not call AI and does not mutate the source string.
 */

import {
  saveDeployDraft,
  type DeployDraft,
} from "@/lib/client/deploy-draft";
import {
  getChain,
  isSupportedChain,
} from "@/lib/chains";
import { hasConvertibleSource } from "@/lib/deployments/types";
import type {
  ConversionError,
  StartCrossChainDeployInput,
} from "@/lib/conversion/types";

export type StartCrossChainDeployResult =
  | { ok: true; draft: DeployDraft }
  | { ok: false; error: ConversionError };

/**
 * Validate chains + source, then write a conversion-locked deploy draft.
 * Caller should `router.push("/deploy")` on success.
 */
export function startCrossChainDeploy(
  input: StartCrossChainDeployInput,
): StartCrossChainDeployResult {
  const { record, targetChainId } = input;

  if (!record?.id || !record.contractName?.trim()) {
    return {
      ok: false,
      error: {
        code: "INVALID_RECORD",
        message: "Invalid deployment record.",
      },
    };
  }

  if (!hasConvertibleSource(record)) {
    return {
      ok: false,
      error: {
        code: "MISSING_SOURCE",
        message:
          "Source not stored for this deployment. Redeploy once from /chat → /deploy to enable conversion.",
      },
    };
  }

  if (!isSupportedChain(record.chainId)) {
    return {
      ok: false,
      error: {
        code: "UNSUPPORTED_SOURCE_CHAIN",
        message: `Source chain ${record.chainId} is not supported by ChainPilot.`,
      },
    };
  }

  if (!isSupportedChain(targetChainId)) {
    return {
      ok: false,
      error: {
        code: "UNSUPPORTED_TARGET_CHAIN",
        message: `Target chain ${targetChainId} is not supported by ChainPilot.`,
      },
    };
  }

  if (targetChainId === record.chainId) {
    return {
      ok: false,
      error: {
        code: "SAME_CHAIN",
        message: "Choose a different target chain than the source deployment.",
      },
    };
  }

  // Exact source bytes — never rewrite (trim only for emptiness already checked).
  const contractSource = record.source!;
  const sourceChain = getChain(record.chainId);
  const targetChain = getChain(targetChainId);

  console.info("[conversion] start", {
    originalDeploymentId: record.id,
    contractName: record.contractName,
    fromChainId: record.chainId,
    fromChain: sourceChain?.name,
    toChainId: targetChainId,
    toChain: targetChain?.name,
    sourceAddress: record.address,
    sourceLength: contractSource.length,
  });

  const simulation = record.simulation
    ? {
        ...record.simulation,
        networkName: targetChain?.name ?? record.simulation.networkName,
        tokenSymbol:
          targetChain?.nativeCurrency.symbol ??
          record.simulation.tokenSymbol,
      }
    : undefined;

  const draft = saveDeployDraft({
    contractSource,
    contractName: record.contractName.trim(),
    chainId: targetChainId,
    summary:
      record.summary?.trim() ||
      `${record.contractName} — same logic converted from chain ${record.chainId} → ${targetChainId}`,
    ...(simulation ? { simulation } : {}),
    originalDeploymentId: record.id,
    conversionLocked: true,
  });

  console.info("[conversion] draft saved", {
    originalDeploymentId: draft.originalDeploymentId,
    targetChainId: draft.chainId,
    conversionLocked: draft.conversionLocked,
  });

  return { ok: true, draft };
}
