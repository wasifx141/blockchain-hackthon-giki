/**
 * Deterministic same-Solidity retarget for a supported target chain.
 * Never rewrites source — validates, optionally compiles, returns deploy draft fields.
 */

import {
  getChain,
  getConversionTargetChains,
  isSupportedChain,
  type SupportedChain,
} from "@/lib/chains";
import { analyzeConvertSource } from "@/lib/conversion/analyze";
import { isPipelineError } from "@/lib/pipeline/errors";
import { runCompilePipeline } from "@/lib/pipeline/run-compile-pipeline";
import type { CompileSuccessResponse } from "@/lib/pipeline/types";

export type ConvertRetargetRequest = {
  source: string;
  contractName: string;
  targetChainId: number;
  sourceChainId?: number;
  /** Optional lineage when converting from a known deployment. */
  originalDeploymentId?: string;
  summary?: string;
  /** When false, skip solc (analyze-only path). Default true. */
  compile?: boolean;
};

export type ConvertDraftPayload = {
  contractSource: string;
  contractName: string;
  chainId: number;
  summary: string;
  conversionLocked: true;
  originalDeploymentId?: string;
};

export type ConvertRetargetSuccess = {
  success: true;
  draft: ConvertDraftPayload;
  sourceChain: SupportedChain | null;
  targetChain: SupportedChain;
  warnings: string[];
  /** Present when compile ran successfully. */
  compile?: Pick<
    CompileSuccessResponse,
    "abi" | "bytecode" | "deployedBytecode" | "compiler" | "deployHints" | "warnings"
  >;
};

export type ConvertRetargetFailure = {
  success: false;
  code:
    | "INVALID_BODY"
    | "VALIDATION_FAILED"
    | "UNSUPPORTED_SOURCE_CHAIN"
    | "UNSUPPORTED_TARGET_CHAIN"
    | "SAME_CHAIN"
    | "COMPILATION_FAILED"
    | "INTERNAL_ERROR";
  message: string;
  errors?: string[];
  details?: string[];
};

export type ConvertRetargetResult =
  | ConvertRetargetSuccess
  | ConvertRetargetFailure;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Retarget the same Solidity to another supported conversion chain.
 */
export function retargetConvertSource(
  input: ConvertRetargetRequest,
): ConvertRetargetResult {
  if (typeof input.source !== "string") {
    return {
      success: false,
      code: "INVALID_BODY",
      message: 'Field "source" must be a string containing Solidity.',
    };
  }
  if (typeof input.contractName !== "string" || !input.contractName.trim()) {
    return {
      success: false,
      code: "INVALID_BODY",
      message: 'Field "contractName" must be a non-empty string.',
    };
  }
  if (
    typeof input.targetChainId !== "number" ||
    !Number.isFinite(input.targetChainId)
  ) {
    return {
      success: false,
      code: "INVALID_BODY",
      message: 'Field "targetChainId" must be a finite number.',
    };
  }

  const targetChainId = Math.trunc(input.targetChainId);
  const contractName = input.contractName.trim();
  const shouldCompile = input.compile !== false;

  let sourceChain: SupportedChain | null = null;
  let sourceChainId: number | undefined;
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
    sourceChainId = Math.trunc(input.sourceChainId);
    if (!isSupportedChain(sourceChainId)) {
      return {
        success: false,
        code: "UNSUPPORTED_SOURCE_CHAIN",
        message: `Source chain ${sourceChainId} is not supported by ChainPilot.`,
      };
    }
    sourceChain = getChain(sourceChainId) ?? null;
  }

  if (!isSupportedChain(targetChainId)) {
    return {
      success: false,
      code: "UNSUPPORTED_TARGET_CHAIN",
      message: `Target chain ${targetChainId} is not supported by ChainPilot.`,
    };
  }

  if (sourceChainId !== undefined && sourceChainId === targetChainId) {
    return {
      success: false,
      code: "SAME_CHAIN",
      message: "Choose a different target chain than the source.",
    };
  }

  const allowedTargets = getConversionTargetChains(sourceChainId);
  const targetChain = allowedTargets.find((c) => c.id === targetChainId);
  if (!targetChain) {
    return {
      success: false,
      code: "UNSUPPORTED_TARGET_CHAIN",
      message:
        sourceChainId !== undefined
          ? `Target chain ${targetChainId} is not a valid conversion target from chain ${sourceChainId}.`
          : `Target chain ${targetChainId} is not a valid conversion target (testnets only).`,
    };
  }

  let originalDeploymentId: string | undefined;
  if (input.originalDeploymentId !== undefined) {
    if (
      typeof input.originalDeploymentId !== "string" ||
      !UUID_RE.test(input.originalDeploymentId.trim())
    ) {
      return {
        success: false,
        code: "INVALID_BODY",
        message: 'Field "originalDeploymentId" must be a UUID when provided.',
      };
    }
    originalDeploymentId = input.originalDeploymentId.trim().toLowerCase();
  }

  const analysis = analyzeConvertSource({
    source: input.source,
    contractName,
    ...(sourceChainId !== undefined ? { sourceChainId } : {}),
  });

  if (!analysis.success) {
    return {
      success: false,
      code: analysis.code,
      message: analysis.message,
      ...(analysis.errors ? { errors: analysis.errors } : {}),
    };
  }

  if (!analysis.valid || !analysis.contractName) {
    return {
      success: false,
      code: "VALIDATION_FAILED",
      message: "Solidity source failed ChainPilot validation.",
      errors: analysis.errors,
    };
  }

  // Exact normalized source bytes — never rewrite.
  const contractSource = analysis.normalizedSource;
  const summary =
    typeof input.summary === "string" && input.summary.trim()
      ? input.summary.trim()
      : sourceChainId !== undefined
        ? `${contractName} — same logic converted from chain ${sourceChainId} → ${targetChainId}`
        : `${contractName} — same logic retargeted to ${targetChain.name}`;

  const draft: ConvertDraftPayload = {
    contractSource,
    contractName: analysis.contractName,
    chainId: targetChainId,
    summary,
    conversionLocked: true,
    ...(originalDeploymentId ? { originalDeploymentId } : {}),
  };

  if (!shouldCompile) {
    return {
      success: true,
      draft,
      sourceChain,
      targetChain,
      warnings: analysis.warnings,
    };
  }

  try {
    const compiled = runCompilePipeline({
      source: contractSource,
      contractName: analysis.contractName,
      chainId: targetChainId,
    });

    const warnings = [
      ...analysis.warnings,
      ...compiled.warnings.filter((w) => !analysis.warnings.includes(w)),
    ];

    return {
      success: true,
      draft,
      sourceChain,
      targetChain,
      warnings,
      compile: {
        abi: compiled.abi,
        bytecode: compiled.bytecode,
        ...(compiled.deployedBytecode
          ? { deployedBytecode: compiled.deployedBytecode }
          : {}),
        compiler: compiled.compiler,
        deployHints: compiled.deployHints,
        warnings: compiled.warnings,
      },
    };
  } catch (error) {
    if (isPipelineError(error)) {
      const code: ConvertRetargetFailure["code"] =
        error.code === "UNSUPPORTED_CHAIN"
          ? "UNSUPPORTED_TARGET_CHAIN"
          : error.code === "VALIDATION_FAILED"
            ? "VALIDATION_FAILED"
            : error.code === "INTERNAL_ERROR"
              ? "INTERNAL_ERROR"
              : "COMPILATION_FAILED";
      return {
        success: false,
        code,
        message: error.message,
        ...(error.details?.length
          ? { details: error.details, errors: error.details }
          : {}),
      };
    }
    console.error("[conversion] retarget unexpected error:", error);
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: "Unexpected error while compiling for the target chain.",
    };
  }
}
