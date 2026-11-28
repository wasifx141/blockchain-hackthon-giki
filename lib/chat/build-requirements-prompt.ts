/**
 * Outbound prompt for an external coding agent / LLM.
 * User copies this, gets structured requirements back, pastes into ChainPilot Chat.
 */

import { getSupportedChains } from "@/lib/chains";

/**
 * Build a ChainPilot-aware requirements prompt.
 * Does not write Solidity — asks the external agent for a fixed checklist.
 */
export function buildRequirementsPrompt(options?: {
  /** Optional idea the user already has (injected into the prompt). */
  userIdea?: string;
}): string {
  const chains = getSupportedChains();
  const chainLines = chains
    .map((c) => {
      const risk = c.requiresRiskAcknowledgement
        ? " — real funds; only if user explicitly accepts"
        : "";
      return `- ${c.name} (chain ID ${c.id}, native ${c.nativeCurrency.symbol})${risk}`;
    })
    .join("\n");

  const ideaBlock = options?.userIdea?.trim()
    ? [
        "## My rough idea",
        "",
        options.userIdea.trim(),
        "",
        "Refine this into the checklist below. Do not invent details I did not imply — mark unknowns clearly.",
        "",
      ].join("\n")
    : [
        "## My rough idea",
        "",
        "(I will describe my idea in the next message, or you may ask me once for a short description.)",
        "",
      ].join("\n");

  return [
    "# Produce contract requirements for ChainPilot",
    "",
    "I will paste your answer into **ChainPilot Chat**, which generates and deploys Solidity for me.",
    "Your job is **requirements only** — do **not** write Solidity, ABIs, or deploy scripts.",
    "",
    ideaBlock,
    "## ChainPilot hard constraints (must respect)",
    "",
    "- Single non-abstract contract; `pragma solidity ^0.8.24;`",
    "- Must inherit OpenZeppelin **Ownable**, **Pausable**, and **ReentrancyGuard** (OZ imports only)",
    "- Prefer `constructor() Ownable(msg.sender) {}` with no constructor args unless essential",
    "- `pause()` may only block new deposits/contributions — withdraw / refund / claim must stay callable while paused (never trap funds)",
    "- No `selfdestruct`, `delegatecall`, non-OZ imports, or linkable libraries",
    "- Supported networks only:",
    chainLines,
    "- Default recommendation: **Avalanche Fuji Testnet (43113)** unless I insist otherwise",
    "",
    "## What I need from you",
    "",
    "Reply with **exactly** this markdown checklist, filled in. Use `TBD` only when I have not decided.",
    "",
    "```markdown",
    "## ChainPilot contract requirements",
    "",
    "- **Purpose:** …",
    "- **Contract type / standard:** (e.g. tip jar, ERC-20, ERC-721, splitter, vesting) …",
    "- **Quantities / caps:** (supply, mint cap, max per wallet, shares, … or n/a) …",
    "- **Pricing:** (amount, when paid, native coin vs free) …",
    "- **Roles:** who can mint / deposit / withdraw / pause / admin …",
    "- **Pause behavior:** what pause blocks; confirm withdraw/claim still work …",
    "- **Target chain:** name + chain ID (from the supported list) …",
    "- **Native token:** AVAX or ETH (matching the chain) …",
    "- **Events / UX notes:** (optional) …",
    "- **Out of scope / must not include:** …",
    "```",
    "",
    "After the checklist, add at most 3 clarifying questions **only** for fields still marked TBD.",
    "If every field is filled, say: `Requirements complete — ready for ChainPilot.` and stop.",
  ].join("\n");
}
