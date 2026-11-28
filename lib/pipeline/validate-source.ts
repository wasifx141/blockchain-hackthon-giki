/**
 * Static Solidity source validation before solc.
 * Enforces Phase 2 safety rules and deployable single-file shape.
 */

import { PipelineError } from "@/lib/pipeline/errors";
import {
  REQUIRED_OZ_IMPORTS,
  type ValidateSourceResult,
} from "@/lib/pipeline/types";

const MAX_SOURCE_CHARS = 200_000;

const FORBIDDEN_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bselfdestruct\s*\(/i, label: "selfdestruct(...)" },
  { pattern: /\bdelegatecall\s*\(/i, label: "delegatecall(...)" },
];

const WARNING_PATTERNS: Array<{ pattern: RegExp; message: string }> = [
  {
    pattern: /\bassembly\s*\{/i,
    message:
      "Inline assembly detected. Prefer high-level Solidity unless strictly necessary.",
  },
  {
    pattern: /\bcreate2\s*\(/i,
    message:
      "create2 detected. Ensure salt/initcode handling is intentional and safe.",
  },
];

/**
 * Strip markdown code fences AI models often wrap around Solidity.
 * Returns cleaned source + whether fences were present.
 */
export function stripMarkdownFences(source: string): {
  source: string;
  stripped: boolean;
} {
  const trimmed = source.trim();
  const fenced = /^```(?:solidity|sol)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
  if (fenced) {
    return { source: fenced[1].trim(), stripped: true };
  }
  // Partial leading fence without clean closing — still strip common wrappers.
  if (trimmed.startsWith("```")) {
    const withoutOpen = trimmed.replace(/^```(?:solidity|sol)?\s*\n?/i, "");
    const withoutClose = withoutOpen.replace(/\n?```$/i, "");
    return { source: withoutClose.trim(), stripped: true };
  }
  return { source: trimmed, stripped: false };
}

/**
 * OZ Ownable v5 requires `Ownable(initialOwner)`. Models often emit
 * `Ownable()` or omit the constructor call entirely — both fail solc.
 * Fix the common cases deterministically before validation/compile.
 */
export function autofixOwnableConstructor(source: string): string {
  let result = source.replace(/\bOwnable\s*\(\s*\)/g, "Ownable(msg.sender)");

  const inheritsOwnable = /\bis\s+[^{]*\bOwnable\b/.test(result);
  const hasOwnableCall = /\bOwnable\s*\(\s*[^)\s][^)]*\s*\)/.test(result);
  if (!inheritsOwnable || hasOwnableCall) {
    return result;
  }

  // constructor(...) { → constructor(...) Ownable(msg.sender) {
  if (/\bconstructor\s*\([^)]*\)\s*\{/.test(result)) {
    return result.replace(
      /\bconstructor\s*\(([^)]*)\)\s*\{/,
      "constructor($1) Ownable(msg.sender) {",
    );
  }

  // No constructor at all — insert after the contract's opening brace.
  return result.replace(
    /(\bcontract\s+[A-Za-z_][A-Za-z0-9_]*\b[^{]*\{)/,
    "$1\n    constructor() Ownable(msg.sender) {}\n",
  );
}

function extractImportPaths(source: string): string[] {
  const paths: string[] = [];
  const importRe =
    /import\s+(?:{[^}]+}\s+from\s+)?["']([^"']+)["']\s*;/g;
  let match: RegExpExecArray | null;
  while ((match = importRe.exec(source)) !== null) {
    paths.push(match[1]);
  }
  return paths;
}

/**
 * Find non-abstract contract declarations (interfaces use a different keyword).
 */
export function findDeployableContracts(source: string): string[] {
  const names: string[] = [];
  const contractRe =
    /\b(abstract\s+)?contract\s+([A-Za-z_][A-Za-z0-9_]*)\b/g;
  let match: RegExpExecArray | null;
  while ((match = contractRe.exec(source)) !== null) {
    if (match[1]) {
      continue; // abstract contract — not deployable as the user artifact
    }
    names.push(match[2]);
  }
  return names;
}

/**
 * Pasted files often say ^0.8.0. solc 0.8.24 can compile those.
 * A pragma pinned below 0.8.24 (for example 0.8.17) cannot.
 */
function pragmaCompilableBy0824(source: string): boolean {
  if (pragmaAllows084OrHigher(source)) return true;
  const match = /pragma\s+solidity\s+([^;]+);/i.exec(source);
  if (!match) return false;
  const spec = match[1].trim();
  const caret = /^\^0\.8\.(\d+)$/.exec(spec);
  if (caret) return Number(caret[1]) <= 24;
  if (/^>=\s*0\.8\.\d+/.test(spec) && !/<\s*0\.8\.(2[5-9]|[3-9]\d)/.test(spec)) {
    return true;
  }
  return false;
}

function pragmaAllows084OrHigher(source: string): boolean {
  const pragmaRe = /pragma\s+solidity\s+([^;]+);/i;
  const match = pragmaRe.exec(source);
  if (!match) {
    return false;
  }
  const spec = match[1].trim().toLowerCase();

  // Accept common forms that include 0.8.20+ / 0.8.24.
  if (/^\^0\.8\.(2[0-9]|[3-9]\d)$/.test(spec)) return true;
  if (/^0\.8\.(2[0-9]|[3-9]\d)$/.test(spec)) return true;
  if (/^>=0\.8\.(2[0-9]|[3-9]\d)\s*$/.test(spec)) return true;
  if (/^\^0\.8\.\d+$/.test(spec)) {
    // ^0.8.x where x >= 20
    const m = /\^0\.8\.(\d+)/.exec(spec);
    return m !== null && Number(m[1]) >= 20;
  }
  if (/^0\.8\.(\d+)$/.test(spec)) {
    const m = /^0\.8\.(\d+)$/.exec(spec);
    return m !== null && Number(m[1]) >= 20;
  }
  // Ranges like >=0.8.20 <0.9.0
  if (spec.includes("0.8.")) {
    const versions = [...spec.matchAll(/0\.8\.(\d+)/g)].map((m) =>
      Number(m[1]),
    );
    if (versions.length > 0 && versions.some((v) => v >= 20)) {
      // Reject if upper bound excludes 0.8.20 (e.g. <0.8.20)
      if (/<\s*0\.8\.(0|[1-9]|1\d)\b/.test(spec)) {
        return false;
      }
      return true;
    }
  }
  return false;
}

export type SourceValidationMode = "strict" | "pasted";

/**
 * Pick the contract a pasted file should deploy.
 * One contract in the file wins over a stale or partial name field.
 */
export function resolvePastedContractName(
  source: string,
  hintedName: string,
): { contractName: string; detected: string[]; adjusted: boolean } {
  const { source: normalized } = stripMarkdownFences(source);
  const detected = findDeployableContracts(normalized);
  const hinted = hintedName.trim();
  if (detected.length === 1 && detected[0] !== hinted) {
    return { contractName: detected[0]!, detected, adjusted: true };
  }
  if (hinted && detected.includes(hinted)) {
    return { contractName: hinted, detected, adjusted: false };
  }
  return { contractName: hinted, detected, adjusted: false };
}

/**
 * Validate user Solidity before compilation.
 * `strict` is the chat-generated template (Ownable / Pausable / ReentrancyGuard).
 * `pasted` accepts Solidity copied from elsewhere, as long as this compiler can build it.
 */
export function validateSource(
  source: string,
  contractName: string,
  mode: SourceValidationMode = "strict",
): ValidateSourceResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (typeof source !== "string" || source.trim().length === 0) {
    return {
      valid: false,
      normalizedSource: "",
      errors: ["source must be a non-empty Solidity string."],
      warnings: [],
    };
  }

  if (typeof contractName !== "string" || contractName.trim().length === 0) {
    return {
      valid: false,
      normalizedSource: source,
      errors: ["contractName must be a non-empty string."],
      warnings: [],
    };
  }

  const trimmedName = contractName.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmedName)) {
    errors.push(
      `contractName "${trimmedName}" is not a valid Solidity identifier.`,
    );
  }

  const { source: fencedSource, stripped } = stripMarkdownFences(source);
  if (stripped) {
    warnings.push(
      "Markdown code fences were stripped from the source. The AI must emit raw Solidity only.",
    );
  }

  const beforeOwnableFix = fencedSource;
  const normalizedSource = autofixOwnableConstructor(fencedSource);
  if (normalizedSource !== beforeOwnableFix) {
    warnings.push(
      "Auto-fixed Ownable constructor to Ownable(msg.sender) (required by OpenZeppelin v5).",
    );
  }

  if (normalizedSource.length > MAX_SOURCE_CHARS) {
    errors.push(
      `Source is too large (${normalizedSource.length} chars). Keep contracts relatively small (max ${MAX_SOURCE_CHARS}).`,
    );
  }

  if (!/pragma\s+solidity\s+/i.test(normalizedSource)) {
    errors.push("Missing `pragma solidity` directive.");
  } else if (mode === "strict" && !pragmaAllows084OrHigher(normalizedSource)) {
    errors.push(
      "pragma solidity must allow 0.8.20 or higher (project compiles with 0.8.24). Prefer `pragma solidity ^0.8.24;`.",
    );
  } else if (mode === "pasted" && !pragmaCompilableBy0824(normalizedSource)) {
    errors.push(
      "pragma solidity does not include 0.8.24, which is the compiler ChainPilot uses. Fix in chat can bump it to ^0.8.24.",
    );
  }

  if (mode === "strict") {
    for (const required of REQUIRED_OZ_IMPORTS) {
      if (!normalizedSource.includes(required)) {
        errors.push(`Missing required OpenZeppelin import path: ${required}`);
      }
    }
    if (!/\bis\s+[^{]*\bOwnable\b/.test(normalizedSource)) {
      errors.push("Contract must inherit OpenZeppelin Ownable.");
    }
    if (!/\bis\s+[^{]*\bPausable\b/.test(normalizedSource)) {
      errors.push("Contract must inherit OpenZeppelin Pausable.");
    }
    if (!/\bis\s+[^{]*\bReentrancyGuard\b/.test(normalizedSource)) {
      errors.push("Contract must inherit OpenZeppelin ReentrancyGuard.");
    }
  } else {
    if (!/\bis\s+[^{]*\bOwnable\b/.test(normalizedSource)) {
      warnings.push(
        "Pasted contract does not inherit Ownable. It can still deploy. Fix in chat can add an owner if you want one.",
      );
    }
  }

  // Forbidden dangerous patterns.
  for (const { pattern, label } of FORBIDDEN_PATTERNS) {
    if (pattern.test(normalizedSource)) {
      errors.push(`Forbidden pattern detected: ${label}`);
    }
  }

  for (const { pattern, message } of WARNING_PATTERNS) {
    if (pattern.test(normalizedSource)) {
      warnings.push(message);
    }
  }

  // Imports: only @openzeppelin/contracts/...
  const imports = extractImportPaths(normalizedSource);
  for (const importPath of imports) {
    if (!importPath.startsWith("@openzeppelin/contracts/")) {
      errors.push(
        `Unsupported import "${importPath}". Only @openzeppelin/contracts/... imports are allowed.`,
      );
    }
    if (importPath.includes("..") || importPath.includes("\\")) {
      errors.push(`Unsafe import path rejected: "${importPath}"`);
    }
  }

  const deployable = findDeployableContracts(normalizedSource);
  if (deployable.length === 0) {
    errors.push(
      "No deployable `contract` found. Define exactly one non-abstract contract.",
    );
  } else if (deployable.length > 1 && !deployable.includes(trimmedName)) {
    errors.push(
      `Several contracts found (${deployable.join(", ")}). Set the contract name to the one you want to deploy.`,
    );
  } else if (
    mode === "strict" &&
    deployable.length === 1 &&
    deployable[0] !== trimmedName
  ) {
    errors.push(
      `contractName "${trimmedName}" does not match the deployable contract "${deployable[0]}".`,
    );
  } else if (
    mode === "pasted" &&
    deployable.length === 1 &&
    deployable[0] !== trimmedName
  ) {
    warnings.push(
      `Using contract "${deployable[0]}" from the source instead of "${trimmedName}".`,
    );
  }

  // Ownership: Ownable(msg.sender) is required after autofix in strict mode.
  if (
    /\bis\s+[^{]*\bOwnable\b/.test(normalizedSource) &&
    !/Ownable\s*\(\s*msg\.sender\s*\)/.test(normalizedSource)
  ) {
    const message =
      "Constructor must call Ownable(msg.sender) so the deployer owns the contract.";
    if (mode === "strict") {
      errors.push(message);
    } else {
      warnings.push(message);
    }
  }

  const hasPause = /\bfunction\s+pause\s*\(/.test(normalizedSource);
  const hasExit =
    /\bfunction\s+withdraw\s*\(/.test(normalizedSource) ||
    /\bfunction\s+refund\s*\(/.test(normalizedSource) ||
    /\bfunction\s+claim\s*\(/.test(normalizedSource);

  if (hasPause && !hasExit) {
    warnings.push(
      "Contract defines pause() but no withdraw/refund/claim. Ensure pause cannot trap user funds.",
    );
  }

  // If withdraw/refund exist, ensure they are not gated by whenNotPaused (heuristic).
  const withdrawLike =
    normalizedSource.match(
      /function\s+(withdraw|refund|claim)\s*\([^)]*\)[^{]*\{/g,
    ) ?? [];
  for (const header of withdrawLike) {
    if (/\bwhenNotPaused\b/.test(header)) {
      const message = `Exit function appears gated by whenNotPaused (${header.slice(0, 48)}…). Withdraw/refund/claim must remain callable while paused.`;
      if (mode === "strict") {
        errors.push(message);
      } else {
        warnings.push(message);
      }
    }
  }

  return {
    valid: errors.length === 0,
    normalizedSource,
    errors,
    warnings,
  };
}

/**
 * Strict gate for the orchestrator.
 */
export function assertValidSource(
  source: string,
  contractName: string,
  mode: SourceValidationMode = "strict",
): ValidateSourceResult {
  const result = validateSource(source, contractName, mode);
  if (!result.valid) {
    throw new PipelineError(
      "VALIDATION_FAILED",
      "Solidity source failed ChainPilot validation.",
      { details: result.errors },
    );
  }
  return result;
}
