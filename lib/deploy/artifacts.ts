/**
 * Compile artifacts helpers — ensure deploy never uses stale bytecode.
 */

import type { CompileSuccessResponse } from "@/lib/pipeline/types";
import type { DeployArtifacts } from "@/lib/deploy/types";

export type CompileInputSnapshot = {
  source: string;
  contractName: string;
  chainId: number;
};

/**
 * Stable fingerprint of the inputs that produced a compile.
 * Any edit to source / name / chainId must invalidate artifacts.
 */
export function compileInputsFingerprint(input: CompileInputSnapshot): string {
  return [
    String(input.chainId),
    input.contractName.trim(),
    // Normalize newlines so trivial editor differences still match when equal.
    input.source.replace(/\r\n/g, "\n"),
  ].join("\0");
}

export function toDeployArtifacts(
  result: CompileSuccessResponse,
): DeployArtifacts {
  const artifacts: DeployArtifacts = {
    abi: result.abi,
    bytecode: result.bytecode,
    contractName: result.contractName,
    chainId: result.chainId,
    compiler: result.compiler,
    warnings: result.warnings,
    deployHints: result.deployHints,
  };
  if (result.deployedBytecode) {
    artifacts.deployedBytecode = result.deployedBytecode;
  }
  return artifacts;
}

export function artifactsMatchInputs(
  artifacts: DeployArtifacts | null,
  fingerprint: string | null,
  input: CompileInputSnapshot,
): boolean {
  if (!artifacts || !fingerprint) {
    return false;
  }
  if (artifacts.contractName !== input.contractName.trim()) {
    return false;
  }
  if (artifacts.chainId !== input.chainId) {
    return false;
  }
  return fingerprint === compileInputsFingerprint(input);
}
