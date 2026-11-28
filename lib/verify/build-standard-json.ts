/**
 * Build Solidity standard-JSON input for explorer verification.
 * Mirrors compile-time settings and pulls in OpenZeppelin sources via imports.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { resolveOpenZeppelinImport } from "@/lib/pipeline/compile-contract";
import {
  PIPELINE_COMPILER_DEFAULTS,
  type CompilerSettings,
} from "@/lib/pipeline/types";

/** Same user source unit name as compile-contract.ts. */
export const USER_SOURCE_UNIT = "Contract.sol";

const OZ_PREFIX = "@openzeppelin/contracts/";
const IMPORT_RE =
  /import\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']\s*;/g;

export type StandardJsonInput = {
  language: "Solidity";
  sources: Record<string, { content: string }>;
  settings: {
    optimizer: { enabled: boolean; runs: number };
    evmVersion: string;
    metadata?: { bytecodeHash: string };
    outputSelection: Record<string, Record<string, string[]>>;
  };
};

export type BuildStandardJsonResult =
  | { ok: true; input: StandardJsonInput; contractNamePath: string }
  | { ok: false; message: string };

function extractImports(source: string): string[] {
  const found: string[] = [];
  IMPORT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = IMPORT_RE.exec(source)) !== null) {
    const target = match[1]?.trim();
    if (target) found.push(target);
  }
  return found;
}

/**
 * Resolve an import path relative to the current source unit name.
 * Only `@openzeppelin/contracts/*` (and relatives within it) are allowed.
 */
function resolveImportUnit(
  fromUnit: string,
  importPath: string,
): { unit: string; absolute: string } | { error: string } {
  const trimmed = importPath.trim();
  let unit: string;

  if (trimmed.startsWith(OZ_PREFIX)) {
    unit = trimmed;
  } else if (trimmed.startsWith(".") || trimmed.startsWith("/")) {
    if (!fromUnit.startsWith(OZ_PREFIX)) {
      return {
        error: `Relative import "${trimmed}" is only allowed from OpenZeppelin sources.`,
      };
    }
    unit = path.posix.normalize(path.posix.join(path.posix.dirname(fromUnit), trimmed));
    if (!unit.startsWith(OZ_PREFIX)) {
      return {
        error: `Import "${trimmed}" escaped OpenZeppelin root from ${fromUnit}.`,
      };
    }
  } else {
    return {
      error: `Import not allowed for verification: "${trimmed}". Only ${OZ_PREFIX}* is permitted.`,
    };
  }

  try {
    const absolute = resolveOpenZeppelinImport(unit);
    return { unit, absolute };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : `Failed to resolve import "${trimmed}".`,
    };
  }
}

/**
 * Collect user source + transitive OZ imports into a sources map.
 */
export function collectVerificationSources(
  userSource: string,
): { ok: true; sources: Record<string, { content: string }> } | { ok: false; message: string } {
  const sources: Record<string, { content: string }> = {
    [USER_SOURCE_UNIT]: { content: userSource },
  };

  const queue: string[] = [USER_SOURCE_UNIT];
  const seen = new Set<string>([USER_SOURCE_UNIT]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const content = sources[current]?.content;
    if (!content) continue;

    for (const importPath of extractImports(content)) {
      const resolved = resolveImportUnit(current, importPath);
      if ("error" in resolved) {
        return { ok: false, message: resolved.error };
      }
      if (seen.has(resolved.unit)) continue;
      seen.add(resolved.unit);
      try {
        sources[resolved.unit] = {
          // Scoped under node_modules/@openzeppelin/contracts (see resolveOpenZeppelinImport).
          content: readFileSync(
            /* turbopackIgnore: true */ resolved.absolute,
            "utf8",
          ),
        };
      } catch {
        return {
          ok: false,
          message: `Could not read source for ${resolved.unit}.`,
        };
      }
      queue.push(resolved.unit);
    }
  }

  return { ok: true, sources };
}

/**
 * Build standard-JSON input matching AvaCore compile settings.
 * `contractNamePath` is `Contract.sol:MyContract` for the explorer API.
 */
export function buildStandardJsonInput(input: {
  source: string;
  contractName: string;
  compiler?: CompilerSettings;
}): BuildStandardJsonResult {
  const compiler = input.compiler ?? PIPELINE_COMPILER_DEFAULTS;
  const collected = collectVerificationSources(input.source);
  if (!collected.ok) {
    return collected;
  }

  const standardInput: StandardJsonInput = {
    language: "Solidity",
    sources: collected.sources,
    settings: {
      optimizer: {
        enabled: compiler.optimizer.enabled,
        runs: compiler.optimizer.runs,
      },
      evmVersion: compiler.evmVersion,
      // Match compile-contract.ts so bytecode metadata hashes align.
      metadata: {
        bytecodeHash: "ipfs",
      },
      outputSelection: {
        "*": {
          "*": ["abi", "evm.bytecode", "evm.deployedBytecode"],
        },
      },
    },
  };

  const name = input.contractName.trim();
  if (!name) {
    return { ok: false, message: "Contract name is required for verification." };
  }

  return {
    ok: true,
    input: standardInput,
    contractNamePath: `${USER_SOURCE_UNIT}:${name}`,
  };
}
