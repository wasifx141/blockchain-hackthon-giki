/**
 * Ordered compile pipeline orchestrator.
 *
 * 1) validate chain  2) validate source  3) solc compile  4) post-checks
 * Unsupported chains never reach solc (or the future AI layer).
 */

import { compileContract } from "@/lib/pipeline/compile-contract";
import {
  isPipelineError,
  PipelineError,
} from "@/lib/pipeline/errors";
import { postCompileChecks } from "@/lib/pipeline/post-compile-checks";
import {
  PIPELINE_COMPILER_DEFAULTS,
  type CompileRequest,
  type CompileSuccessResponse,
} from "@/lib/pipeline/types";
import { assertSupportedChain } from "@/lib/pipeline/validate-chain";
import { assertValidSource } from "@/lib/pipeline/validate-source";

function normalizeRequest(input: CompileRequest): CompileRequest {
  return {
    source: input.source,
    contractName: input.contractName.trim(),
    chainId: Math.trunc(input.chainId),
  };
}

/**
 * Run the full compile pipeline. Throws PipelineError on expected failures.
 * Unexpected errors are wrapped as INTERNAL_ERROR (after server-side logging).
 */
export function runCompilePipeline(
  input: CompileRequest,
): CompileSuccessResponse {
  try {
    if (
      typeof input.source !== "string" ||
      typeof input.contractName !== "string" ||
      typeof input.chainId !== "number" ||
      !Number.isFinite(input.chainId)
    ) {
      throw new PipelineError(
        "INVALID_BODY",
        'Invalid compile request. Expected { source: string, contractName: string, chainId: number }.',
      );
    }

    const request = normalizeRequest(input);
    if (!request.contractName) {
      throw new PipelineError(
        "INVALID_BODY",
        "contractName must be a non-empty string.",
      );
    }

    // a) Chain gate — refuse unsupported before any compile work.
    const chainResult = assertSupportedChain(request.chainId);
    const chain = chainResult.chain;
    if (!chain) {
      throw new PipelineError(
        "UNSUPPORTED_CHAIN",
        chainResult.message,
      );
    }

    // b) Source validation (OZ imports, dangerous patterns, single contract).
    const sourceResult = assertValidSource(
      request.source,
      request.contractName,
    );

    const warnings: string[] = [...sourceResult.warnings];
    if (chainResult.warning) {
      // Surface mainnet warning early even before post-checks.
      warnings.push(chainResult.warning);
    }

    // c–d) Compile + extract ABI/bytecode.
    const compiled = compileContract(
      sourceResult.normalizedSource,
      request.contractName,
    );

    // e) Post-compile checks + deploy hints for the wallet UI.
    const post = postCompileChecks(compiled, chain);

    // Deduplicate warnings while preserving order.
    const mergedWarnings = [...warnings, ...post.warnings].filter(
      (warning, index, all) => all.indexOf(warning) === index,
    );

    const response: CompileSuccessResponse = {
      success: true,
      abi: compiled.abi,
      bytecode: compiled.bytecode,
      deployedBytecode: compiled.deployedBytecode,
      contractName: request.contractName,
      chainId: chain.id,
      compiler: { ...PIPELINE_COMPILER_DEFAULTS },
      warnings: mergedWarnings,
      deployHints: post.deployHints,
    };

    return response;
  } catch (error) {
    if (isPipelineError(error)) {
      throw error;
    }

    console.error("[ChainPilot compile pipeline] unexpected error:", error);
    throw new PipelineError(
      "INTERNAL_ERROR",
      "An unexpected error occurred in the compile pipeline.",
      { cause: error },
    );
  }
}
