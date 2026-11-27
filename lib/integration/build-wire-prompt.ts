/**
 * High-quality “wire it into my app” prompt for Cursor / Lovable / v0.
 */

import { getSupportedChain } from "@/lib/chains";
import { buildDeploymentJson } from "@/lib/integration/build-deployment-json";
import type { IntegrationPackSource } from "@/lib/integration/types";

export function buildWirePrompt(source: IntegrationPackSource): string {
  const chain = getSupportedChain(source.chainId);
  const deployment = buildDeploymentJson(source);
  const networkLabel = chain
    ? `${chain.name} (chain ID ${chain.id})`
    : `chain ID ${source.chainId}`;
  const summary =
    source.summary?.trim() ||
    `${source.contractName} is an Ownable + Pausable + ReentrancyGuard contract deployed via ChainPilot.`;

  const abiPreview = JSON.stringify(source.abi, null, 2);

  return [
    `# Integrate ChainPilot contract: ${source.contractName}`,
    "",
    "I deployed a smart contract with ChainPilot. Please integrate it into my existing app using **viem** and/or **wagmi**. Do not introduce a custodial server key — users sign with their own wallet.",
    "",
    "## Deployment",
    "",
    `- **Contract name:** ${source.contractName}`,
    `- **Address:** \`${source.address}\``,
    `- **Network:** ${networkLabel}`,
    `- **Deploy tx:** \`${source.txHash}\``,
    `- **Explorer:** ${deployment.explorerUrl}`,
    source.ownerAddress
      ? `- **Owner (Ownable):** \`${source.ownerAddress}\``
      : null,
    `- **Deployed at:** ${deployment.deployedAt}`,
    "",
    "## What it does",
    "",
    summary,
    "",
    "## Safety rules (must follow)",
    "",
    "1. The contract inherits OpenZeppelin **Ownable**, **Pausable**, and **ReentrancyGuard**.",
    "2. `pause()` must only block new deposits/contributions — withdraw / refund / claim stay available (never trap funds).",
    "3. Prefer reading `owner()` and `paused()` before privileged writes.",
    "4. Use the user’s wallet for writes (`walletClient` / wagmi hooks). Never hard-code a private key.",
    "5. Target only the chain ID above; refuse other networks in the UI.",
    chain?.warning ? `6. Mainnet warning: ${chain.warning}` : null,
    "",
    "## What I need from you",
    "",
    "- Wire address + ABI into my app config (env vars like `NEXT_PUBLIC_CONTRACT_ADDRESS` / `NEXT_PUBLIC_CHAIN_ID` are fine).",
    "- Add typed read/write helpers (or wagmi hooks) for the important functions: at least `owner`, `paused`, `pause`, `unpause`, plus deposit/withdraw-style methods present in the ABI.",
    "- Show clear wrong-network and not-owner errors.",
    "- Keep the UI small and trustworthy — connect wallet → interact → show tx/explorer links.",
    "",
    "## ABI (JSON)",
    "",
    "```json",
    abiPreview,
    "```",
    "",
    "Use this ABI exactly. If my repo already has wagmi/RainbowKit, reuse that stack instead of inventing a parallel wallet layer.",
    "",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}
