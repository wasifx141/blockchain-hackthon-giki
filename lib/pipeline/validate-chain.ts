/**
 * Chain gate for the compile pipeline.
 * Unsupported chains must be rejected before any solc work (and before AI later).
 */

import {
  formatSupportedChainsList,
  getSupportedChain,
  getSupportedChains,
  isSupportedChain,
} from "@/lib/chains";
import { PipelineError } from "@/lib/pipeline/errors";
import type {
  SupportedChainSummary,
  ValidateChainResult,
} from "@/lib/pipeline/types";

export function supportedChainsSummary(): SupportedChainSummary[] {
  return getSupportedChains().map((chain) => ({
    id: chain.id,
    name: chain.name,
    isTestnet: chain.isTestnet,
    warning: chain.warning,
  }));
}

/**
 * Validate that chainId is in the ChainPilot registry.
 * Does not throw — returns a result object for flexible callers.
 */
export function validateChain(chainId: number): ValidateChainResult {
  if (!Number.isFinite(chainId)) {
    return {
      supported: false,
      message: "chainId must be a finite number.",
      warning: null,
    };
  }

  const normalizedId = Math.trunc(chainId);

  if (!isSupportedChain(normalizedId)) {
    return {
      supported: false,
      message: `Chain ID ${normalizedId} is not supported by ChainPilot. Supported chains: ${formatSupportedChainsList()}.`,
      warning: null,
    };
  }

  const chain = getSupportedChain(normalizedId);
  if (!chain) {
    return {
      supported: false,
      message: `Chain ID ${normalizedId} is not supported by ChainPilot. Supported chains: ${formatSupportedChainsList()}.`,
      warning: null,
    };
  }

  const message = chain.warning
    ? `${chain.name} (chain ID ${chain.id}) is supported. Warning: ${chain.warning}`
    : `${chain.name} (chain ID ${chain.id}) is supported.`;

  return {
    supported: true,
    chain,
    message,
    warning: chain.warning,
  };
}

/**
 * Strict gate used by the compile orchestrator — throws PipelineError on failure.
 */
export function assertSupportedChain(chainId: number): ValidateChainResult {
  const result = validateChain(chainId);
  if (!result.supported || !result.chain) {
    throw new PipelineError("UNSUPPORTED_CHAIN", result.message, {
      supportedChains: supportedChainsSummary(),
    });
  }
  return result;
}
