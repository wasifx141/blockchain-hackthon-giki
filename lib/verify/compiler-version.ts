/**
 * Map pipeline compiler version → explorer `compilerversion` string.
 * Explorers expect e.g. `v0.8.24+commit.e11b9ed9`.
 */

import solc from "solc";

import { PIPELINE_COMPILER_DEFAULTS } from "@/lib/pipeline/types";

/** Prefer the embedded solc-js build string; fall back to a known 0.8.24 commit. */
const FALLBACK_COMMIT: Record<string, string> = {
  "0.8.24": "commit.e11b9ed9",
};

/**
 * `solc.version()` → `0.8.24+commit.e11b9ed9.Emscripten.clang`
 * Explorer wants → `v0.8.24+commit.e11b9ed9`
 */
export function toExplorerCompilerVersion(
  pipelineVersion: string = PIPELINE_COMPILER_DEFAULTS.version,
): string {
  const trimmed = pipelineVersion.trim().replace(/^v/i, "");
  try {
    const raw = String(solc.version());
    // Match 0.8.24+commit.e11b9ed9 (drop trailing .Emscripten.clang)
    const match = raw.match(/^(\d+\.\d+\.\d+\+commit\.[0-9a-f]+)/i);
    if (match?.[1]) {
      const embedded = match[1];
      if (embedded.startsWith(trimmed)) {
        return `v${embedded}`;
      }
    }
  } catch {
    // solc unavailable in some edge runtimes — use table fallback.
  }

  const commit = FALLBACK_COMMIT[trimmed];
  if (commit) {
    return `v${trimmed}+${commit}`;
  }
  return `v${trimmed}`;
}
