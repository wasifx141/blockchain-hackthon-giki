/**
 * Post-solc static checks on ABI + bytecode before handing artifacts to deploy UI.
 */

import { MAX_CONTRACT_SIZE_BYTES } from "@/lib/pipeline/compile-contract";
import { PipelineError } from "@/lib/pipeline/errors";
import type {
  Abi,
  CompileContractResult,
  ConstructorInput,
  DeployHints,
} from "@/lib/pipeline/types";
import type { SupportedChain } from "@/lib/chains";
import type { SourceValidationMode } from "@/lib/pipeline/validate-source";

export type PostCompileCheckResult = {
  warnings: string[];
  deployHints: DeployHints;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getAbiFunctions(abi: Abi): Array<{ name: string; type: string }> {
  const out: Array<{ name: string; type: string }> = [];
  for (const item of abi) {
    if (!isRecord(item)) continue;
    const type = typeof item.type === "string" ? item.type : "";
    const name = typeof item.name === "string" ? item.name : "";
    if (type === "function" && name) {
      out.push({ name, type });
    }
  }
  return out;
}

function getConstructorInputs(abi: Abi): ConstructorInput[] {
  for (const item of abi) {
    if (!isRecord(item)) continue;
    if (item.type !== "constructor") continue;
    const inputs = Array.isArray(item.inputs) ? item.inputs : [];
    return inputs.map((input) => {
      const row = isRecord(input) ? input : {};
      return {
        name: typeof row.name === "string" ? row.name : "",
        type: typeof row.type === "string" ? row.type : "unknown",
      };
    });
  }
  return [];
}

function bytecodeByteLength(bytecode: string): number {
  const hex = bytecode.startsWith("0x") ? bytecode.slice(2) : bytecode;
  if (!hex || hex === "0") {
    return 0;
  }
  // Each byte is two hex chars; odd length is malformed — floor.
  return Math.floor(hex.length / 2);
}

/**
 * Validate compiled artifacts and build deployHints for the next phase.
 */
export function postCompileChecks(
  compiled: CompileContractResult,
  chain: SupportedChain,
  mode: SourceValidationMode = "strict",
): PostCompileCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [...compiled.warnings];

  if (!compiled.bytecode || compiled.bytecode === "0x") {
    errors.push("Creation bytecode is empty.");
  }

  const creationSize = bytecodeByteLength(compiled.bytecode);
  const runtimeSize = bytecodeByteLength(compiled.deployedBytecode);

  if (creationSize === 0) {
    errors.push("Creation bytecode length is zero.");
  }

  // EIP-170 applies to deployed (runtime) code.
  if (runtimeSize > MAX_CONTRACT_SIZE_BYTES) {
    errors.push(
      `Deployed bytecode is ${runtimeSize} bytes, exceeding the EIP-170 limit of ${MAX_CONTRACT_SIZE_BYTES}. Deployment will fail on-chain.`,
    );
  } else if (runtimeSize > MAX_CONTRACT_SIZE_BYTES * 0.9) {
    warnings.push(
      `Deployed bytecode is ${runtimeSize} bytes (near the ${MAX_CONTRACT_SIZE_BYTES}-byte EIP-170 limit). Deployment may fail if the chain enforces the cap.`,
    );
  }

  const functions = getAbiFunctions(compiled.abi);
  const functionNames = new Set(functions.map((f) => f.name));

  if (!functionNames.has("owner")) {
    const message =
      "ABI is missing owner(). ChainPilot-generated contracts should inherit Ownable.";
    if (mode === "strict") errors.push(message);
    else warnings.push(message);
  }
  if (!functionNames.has("pause")) {
    const message =
      "ABI is missing pause(). ChainPilot-generated contracts should expose pause().";
    if (mode === "strict") errors.push(message);
    else warnings.push(message);
  }
  if (!functionNames.has("unpause")) {
    warnings.push(
      "ABI is missing unpause(). Prefer exposing unpause() so pausing is reversible.",
    );
  }
  if (!functionNames.has("paused")) {
    warnings.push(
      "ABI is missing paused(). Prefer the Pausable paused() view for clients.",
    );
  }

  const hasExit =
    functionNames.has("withdraw") ||
    functionNames.has("refund") ||
    functionNames.has("claim");
  if (functionNames.has("pause") && !hasExit) {
    warnings.push(
      "ABI has pause() but no withdraw/refund/claim. Confirm pause cannot trap funds before deploying.",
    );
  }

  if (errors.length > 0) {
    throw new PipelineError(
      "POST_CHECK_FAILED",
      "Compiled artifact failed ChainPilot post-compile checks.",
      { details: errors },
    );
  }

  const constructorInputs = getConstructorInputs(compiled.abi);

  const deployHints: DeployHints = {
    requiresConstructorArgs: constructorInputs.length > 0,
    constructorInputs,
    isMainnet: !chain.isTestnet,
    mainnetWarning: chain.warning,
    estimatedBytecodeSize: runtimeSize > 0 ? runtimeSize : creationSize,
  };

  if (deployHints.requiresConstructorArgs) {
    warnings.push(
      `Constructor requires ${constructorInputs.length} argument(s). The deploy UI must encode constructor args or deployment will revert.`,
    );
  }

  if (deployHints.isMainnet && deployHints.mainnetWarning) {
    warnings.push(deployHints.mainnetWarning);
  }

  return { warnings, deployHints };
}
