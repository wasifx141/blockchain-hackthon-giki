/**
 * Static analysis for pasted Solidity before cross-chain retarget.
 * No AI, no solc — uses the same ChainPilot source gates as compile.
 */

import {
  getChain,
  getConversionTargetChains,
  isSupportedChain,
  type SupportedChain,
} from "@/lib/chains";
import {
  findDeployableContracts,
  stripMarkdownFences,
  validateSource,
} from "@/lib/pipeline/validate-source";

export type ConvertAnalyzeRequest = {
  source: string;
  /** Optional; when omitted, inferred from the single deployable contract. */
  contractName?: string;
  /** Optional “from” chain for UI context / SAME_CHAIN checks later. */
  sourceChainId?: number;
};

export type ConvertAnalyzeSuccess = {
  success: true;
  valid: boolean;
  contractName: string | null;
  normalizedSource: string;
  detectedContracts: string[];
  errors: string[];
  warnings: string[];
  sourceChain: SupportedChain | null;
  targetChains: Array<{
    id: number;
    name: string;
    isTestnet: boolean;
  }>;
};

export type ConvertAnalyzeFailure = {
  success: false;
  code: "INVALID_BODY" | "UNSUPPORTED_SOURCE_CHAIN";
  message: string;
  errors?: string[];
};

export type ConvertAnalyzeResult = ConvertAnalyzeSuccess | ConvertAnalyzeFailure;

/**
 * Analyze pasted Solidity for convert UI (errors in red, then enable Convert).
 */
export function analyzeConvertSource(
  input: ConvertAnalyzeRequest,
): ConvertAnalyzeResult {
  if (typeof input.source !== "string") {
    return {
      success: false,
      code: "INVALID_BODY",
      message: 'Field "source" must be a string containing Solidity.',
    };
  }

  let sourceChain: SupportedChain | null = null;
  if (input.sourceChainId !== undefined) {
    if (
      typeof input.sourceChainId !== "number" ||
      !Number.isFinite(input.sourceChainId)
    ) {
      return {
        success: false,
        code: "INVALID_BODY",
        message: 'Field "sourceChainId" must be a finite number when provided.',
      };
    }
    const chainId = Math.trunc(input.sourceChainId);
    if (!isSupportedChain(chainId)) {
      return {
        success: false,
        code: "UNSUPPORTED_SOURCE_CHAIN",
        message: `Source chain ${chainId} is not supported by ChainPilot.`,
      };
    }
    sourceChain = getChain(chainId) ?? null;
  }

  const { source: stripped } = stripMarkdownFences(input.source);
  const detectedContracts = findDeployableContracts(stripped);

  const providedName =
    typeof input.contractName === "string" && input.contractName.trim()
      ? input.contractName.trim()
      : null;

  const inferredName =
    providedName ??
    (detectedContracts.length === 1 ? detectedContracts[0]! : null);

  const targetChains = getConversionTargetChains(sourceChain?.id).map((c) => ({
    id: c.id,
    name: c.name,
    isTestnet: c.isTestnet,
  }));

  if (!inferredName) {
    const errors: string[] = [];
    if (!stripped.trim()) {
      errors.push("Paste a Solidity contract to convert.");
    } else if (detectedContracts.length === 0) {
      errors.push(
        "No deployable `contract` found. Define exactly one non-abstract contract.",
      );
    } else {
      errors.push(
        `Multiple contracts found (${detectedContracts.join(", ")}). Provide contractName or keep one deployable contract.`,
      );
    }
    return {
      success: true,
      valid: false,
      contractName: null,
      normalizedSource: stripped,
      detectedContracts,
      errors,
      warnings: [],
      sourceChain,
      targetChains,
    };
  }

  const validation = validateSource(input.source, inferredName);

  return {
    success: true,
    valid: validation.valid,
    contractName: inferredName,
    normalizedSource: validation.normalizedSource,
    detectedContracts,
    errors: validation.errors,
    warnings: validation.warnings,
    sourceChain,
    targetChains,
  };
}
