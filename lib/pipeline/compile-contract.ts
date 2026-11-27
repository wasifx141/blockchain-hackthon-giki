/**
 * Compile a single user Solidity file with solc-js.
 * OpenZeppelin imports are resolved only from node_modules/@openzeppelin/contracts.
 */

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

import solc from "solc";

import { PipelineError } from "@/lib/pipeline/errors";
import {
  PIPELINE_COMPILER_DEFAULTS,
  type Abi,
  type CompileContractResult,
} from "@/lib/pipeline/types";

const USER_SOURCE_UNIT = "Contract.sol";
const OZ_PREFIX = "@openzeppelin/contracts/";

/** EIP-170 max contract code size (bytes) — useful deploy warning threshold. */
export const MAX_CONTRACT_SIZE_BYTES = 24_576;

type SolcBytecode = {
  object?: string;
  linkReferences?: Record<string, unknown>;
};

type SolcContractOutput = {
  abi?: Abi;
  evm?: {
    bytecode?: SolcBytecode;
    deployedBytecode?: SolcBytecode;
  };
};

type SolcError = {
  severity?: string;
  formattedMessage?: string;
  message?: string;
  type?: string;
  component?: string;
  sourceLocation?: { file?: string; start?: number; end?: number };
};

type SolcOutput = {
  errors?: SolcError[];
  contracts?: Record<string, Record<string, SolcContractOutput>>;
  sources?: Record<string, unknown>;
};

function getOpenZeppelinRoot(): string {
  return path.resolve(
    process.cwd(),
    "node_modules",
    "@openzeppelin",
    "contracts",
  );
}

/**
 * Resolve an import path safely under node_modules/@openzeppelin/contracts.
 * Rejects path traversal and non-OZ imports.
 */
export function resolveOpenZeppelinImport(importPath: string): string {
  const trimmed = importPath.trim();

  if (!trimmed.startsWith(OZ_PREFIX)) {
    throw new PipelineError(
      "COMPILATION_FAILED",
      `Import not allowed during compilation: "${importPath}". Only ${OZ_PREFIX}* is permitted.`,
    );
  }

  if (
    trimmed.includes("\0") ||
    trimmed.includes("\\") ||
    trimmed.split("/").includes("..")
  ) {
    throw new PipelineError(
      "COMPILATION_FAILED",
      `Unsafe import path rejected: "${importPath}"`,
    );
  }

  const relative = trimmed.slice(OZ_PREFIX.length);
  const ozRoot = getOpenZeppelinRoot();
  const absolute = path.resolve(ozRoot, relative);

  const relativeToRoot = path.relative(ozRoot, absolute);
  if (
    relativeToRoot.startsWith("..") ||
    path.isAbsolute(relativeToRoot)
  ) {
    throw new PipelineError(
      "COMPILATION_FAILED",
      `Import escaped OpenZeppelin root: "${importPath}"`,
    );
  }

  if (!existsSync(absolute)) {
    throw new PipelineError(
      "COMPILATION_FAILED",
      `OpenZeppelin file not found for import "${importPath}" (resolved ${absolute}). Ensure @openzeppelin/contracts is installed.`,
    );
  }

  return absolute;
}

function findImports(importPath: string): { contents: string } | { error: string } {
  try {
    const absolute = resolveOpenZeppelinImport(importPath);
    return { contents: readFileSync(absolute, "utf8") };
  } catch (error) {
    const message =
      error instanceof PipelineError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Failed to resolve import";
    return { error: message };
  }
}

function ensure0x(hex: string): string {
  const cleaned = hex.trim();
  if (!cleaned) {
    return "0x";
  }
  return cleaned.startsWith("0x") ? cleaned : `0x${cleaned}`;
}

function formatSolcErrors(errors: SolcError[] | undefined): string[] {
  if (!errors || errors.length === 0) {
    return [];
  }
  return errors
    .filter((e) => (e.severity ?? "error").toLowerCase() === "error")
    .map(
      (e) =>
        (e.formattedMessage ?? e.message ?? "Unknown solc error").trim(),
    );
}

function formatSolcWarnings(errors: SolcError[] | undefined): string[] {
  if (!errors || errors.length === 0) {
    return [];
  }
  return errors
    .filter((e) => (e.severity ?? "").toLowerCase() === "warning")
    .map(
      (e) =>
        (e.formattedMessage ?? e.message ?? "Unknown solc warning").trim(),
    );
}

function hasUnlinkedLibraries(bytecode: SolcBytecode | undefined): boolean {
  if (!bytecode?.linkReferences) {
    return false;
  }
  return Object.keys(bytecode.linkReferences).length > 0;
}

/**
 * Compile `source` and extract ABI + bytecode for `contractName`.
 */
export function compileContract(
  source: string,
  contractName: string,
): CompileContractResult {
  if (!source.trim()) {
    throw new PipelineError(
      "COMPILATION_FAILED",
      "Cannot compile empty source.",
    );
  }

  const ozRoot = getOpenZeppelinRoot();
  if (!existsSync(ozRoot)) {
    throw new PipelineError(
      "COMPILATION_FAILED",
      "OpenZeppelin contracts are not installed. Run `npm install @openzeppelin/contracts`.",
    );
  }

  const standardInput = {
    language: "Solidity",
    sources: {
      [USER_SOURCE_UNIT]: {
        content: source,
      },
    },
    settings: {
      optimizer: {
        enabled: PIPELINE_COMPILER_DEFAULTS.optimizer.enabled,
        runs: PIPELINE_COMPILER_DEFAULTS.optimizer.runs,
      },
      evmVersion: PIPELINE_COMPILER_DEFAULTS.evmVersion,
      metadata: {
        bytecodeHash: "ipfs",
      },
      outputSelection: {
        "*": {
          "*": [
            "abi",
            "evm.bytecode",
            "evm.deployedBytecode",
          ],
        },
      },
    },
  };

  let rawOutput: string;
  try {
    rawOutput = solc.compile(JSON.stringify(standardInput), {
      import: findImports,
    });
  } catch (error) {
    console.error("[ChainPilot compile] solc threw:", error);
    throw new PipelineError(
      "COMPILATION_FAILED",
      "solc failed to run. See server logs for details.",
      { cause: error },
    );
  }

  let output: SolcOutput;
  try {
    output = JSON.parse(rawOutput) as SolcOutput;
  } catch (error) {
    console.error("[ChainPilot compile] invalid solc JSON:", rawOutput.slice(0, 500));
    throw new PipelineError(
      "COMPILATION_FAILED",
      "solc returned invalid JSON output.",
      { cause: error },
    );
  }

  const fatalErrors = formatSolcErrors(output.errors);
  const warnings = formatSolcWarnings(output.errors);

  if (fatalErrors.length > 0) {
    console.error(
      "[ChainPilot compile] solc errors:\n",
      fatalErrors.join("\n"),
    );
    throw new PipelineError(
      "COMPILATION_FAILED",
      "Solidity compilation failed.",
      { details: fatalErrors },
    );
  }

  const fileContracts = output.contracts?.[USER_SOURCE_UNIT];
  if (!fileContracts || Object.keys(fileContracts).length === 0) {
    // Fall back: search all files for the contract name (OZ artifacts may appear too).
    const all = output.contracts ?? {};
    const matches: Array<{ file: string; name: string; art: SolcContractOutput }> =
      [];
    for (const [file, contracts] of Object.entries(all)) {
      for (const [name, art] of Object.entries(contracts)) {
        if (name === contractName) {
          matches.push({ file, name, art });
        }
      }
    }

    if (matches.length === 0) {
      throw new PipelineError(
        "CONTRACT_NOT_FOUND",
        `Contract "${contractName}" was not found in the compilation output.`,
      );
    }

    // Prefer the user source unit if present among matches.
    const preferred =
      matches.find((m) => m.file === USER_SOURCE_UNIT) ?? matches[0];
    return extractArtifacts(preferred.art, contractName, warnings);
  }

  const artifact = fileContracts[contractName];
  if (!artifact) {
    const available = Object.keys(fileContracts).join(", ") || "(none)";
    throw new PipelineError(
      "CONTRACT_NOT_FOUND",
      `Contract "${contractName}" was not found. Available in user source: ${available}.`,
    );
  }

  return extractArtifacts(artifact, contractName, warnings);
}

function extractArtifacts(
  artifact: SolcContractOutput,
  contractName: string,
  warnings: string[],
): CompileContractResult {
  const creation = artifact.evm?.bytecode;
  const deployed = artifact.evm?.deployedBytecode;

  if (hasUnlinkedLibraries(creation) || hasUnlinkedLibraries(deployed)) {
    throw new PipelineError(
      "COMPILATION_FAILED",
      `Contract "${contractName}" has unlinked library references. ChainPilot only supports fully linked single-file contracts.`,
    );
  }

  const bytecode = ensure0x(creation?.object ?? "");
  const deployedBytecode = ensure0x(deployed?.object ?? "");

  if (bytecode === "0x" || bytecode === "0x0") {
    throw new PipelineError(
      "COMPILATION_FAILED",
      `Contract "${contractName}" produced empty creation bytecode (is it abstract/interface?).`,
    );
  }

  const abi = (artifact.abi ?? []) as Abi;

  return {
    abi,
    bytecode,
    deployedBytecode,
    warnings,
  };
}
