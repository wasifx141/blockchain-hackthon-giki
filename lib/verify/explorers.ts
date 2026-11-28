/**
 * Chain → Etherscan-compatible explorer API registry.
 * Fuji uses Routescan (current Snowtrace backend).
 */

import { getSupportedChain } from "@/lib/chains";
import type { ExplorerApiConfig } from "@/lib/verify/types";

const EXPLORER_APIS: Readonly<Record<number, ExplorerApiConfig>> = {
  // Avalanche Fuji — Routescan v2 (Snowtrace UI)
  43_113: {
    chainId: 43_113,
    explorerName: "SnowTrace Fuji",
    browserUrl: "https://testnet.snowtrace.io",
    apiUrl:
      "https://api.routescan.io/v2/network/testnet/evm/43113/etherscan/api",
    apiKeyEnv: "SNOWTRACE_API_KEY",
  },
  // Avalanche C-Chain mainnet
  43_114: {
    chainId: 43_114,
    explorerName: "SnowTrace",
    browserUrl: "https://snowtrace.io",
    apiUrl:
      "https://api.routescan.io/v2/network/mainnet/evm/43114/etherscan/api",
    apiKeyEnv: "SNOWTRACE_API_KEY",
  },
  // Ethereum Sepolia
  11_155_111: {
    chainId: 11_155_111,
    explorerName: "Etherscan Sepolia",
    browserUrl: "https://sepolia.etherscan.io",
    apiUrl: "https://api-sepolia.etherscan.io/api",
    apiKeyEnv: "ETHERSCAN_API_KEY",
  },
  // Base Sepolia
  84_532: {
    chainId: 84_532,
    explorerName: "BaseScan Sepolia",
    browserUrl: "https://sepolia.basescan.org",
    apiUrl: "https://api-sepolia.basescan.org/api",
    apiKeyEnv: "BASESCAN_API_KEY",
  },
};

export function getExplorerApiConfig(
  chainId: number,
): ExplorerApiConfig | null {
  return EXPLORER_APIS[chainId] ?? null;
}

/** Contract address page on the explorer. */
export function explorerAddressUrl(
  chainId: number,
  address: string,
): string | null {
  const api = getExplorerApiConfig(chainId);
  if (api) {
    return `${api.browserUrl}/address/${address}`;
  }
  const chain = getSupportedChain(chainId);
  if (!chain) return null;
  return `${chain.explorer.url}/address/${address}`;
}

export function readExplorerApiKey(
  config: ExplorerApiConfig,
): string | null {
  const raw = process.env[config.apiKeyEnv]?.trim();
  if (!raw) return null;
  return raw;
}

/** Plain-language missing-key message for the UI. */
export function missingApiKeyMessage(config: ExplorerApiConfig): string {
  return `Missing ${config.apiKeyEnv}. Add it to the server .env to verify on ${config.explorerName}.`;
}
