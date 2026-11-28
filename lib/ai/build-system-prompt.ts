/**
 * Build the runtime system prompt for contract generation.
 * Injects live supported chains from lib/chains.ts and optional session hints.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import {
  formatSupportedChainsList,
  getSupportedChains,
} from "@/lib/chains";
import type { SessionContractSnapshot } from "@/lib/ai/types";

const PROMPT_RELATIVE_PATH = path.join("prompts", "contract-generator.md");

let cachedTemplate: string | null = null;

function loadTemplate(): string {
  if (cachedTemplate && process.env.NODE_ENV !== "development") {
    return cachedTemplate;
  }
  const absolute = path.join(process.cwd(), PROMPT_RELATIVE_PATH);
  cachedTemplate = readFileSync(absolute, "utf8");
  return cachedTemplate;
}

/** Expose for tests that need to reload after editing the markdown file. */
export function clearSystemPromptCache(): void {
  cachedTemplate = null;
}

function buildSupportedChainsBlock(): string {
  const lines = getSupportedChains().map((chain) => {
    const kind = chain.isTestnet ? "testnet" : "mainnet";
    const warn = chain.warning ? ` — ${chain.warning}` : "";
    return `- ${chain.name} (chain ID ${chain.id}, ${kind})${warn}`;
  });
  return `${lines.join("\n")}\n(Also: ${formatSupportedChainsList()})`;
}

function buildSessionHint(
  lastContract?: SessionContractSnapshot | null,
): string {
  if (!lastContract) {
    return "Session: no prior contract yet.";
  }
  return [
    "Session: a prior contract exists.",
    `Last contractName=${lastContract.contractName}, chainId=${lastContract.chainId}.`,
    lastContract.summary
      ? `Last summary: ${lastContract.summary}`
      : "Last summary: (none)",
    "On update requests, revise that contract (same name unless user renames).",
    "The orchestrator may attach the prior source in a user/system note when needed.",
  ].join(" ");
}

export type BuildSystemPromptOptions = {
  lastContract?: SessionContractSnapshot | null;
  /** Extra compact note (e.g. compile-error context already formatted). */
  extraHint?: string;
};

/**
 * Returns the full system prompt string for the OpenAI-compatible chat call.
 */
export function buildSystemPrompt(
  options: BuildSystemPromptOptions = {},
): string {
  const template = loadTemplate();
  let prompt = template
    .split("{{SUPPORTED_CHAINS}}")
    .join(buildSupportedChainsBlock())
    .split("{{SESSION_HINT}}")
    .join(buildSessionHint(options.lastContract ?? null));

  if (options.extraHint?.trim()) {
    prompt += `\n\n## Extra context\n${options.extraHint.trim()}\n`;
  }

  return prompt.trim() + "\n";
}
