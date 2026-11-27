/**
 * Single source of truth for ChainPilot-supported networks.
 * UI, wagmi, and /api/check-chain all read from this registry.
 *
 * Keep this module free of wagmi/RainbowKit imports so API routes stay lean.
 *
 * Phase 2: Avalanche Fuji (primary) + Avalanche C-Chain (risk-gated in UI).
 */

export type SupportedChainExplorer = {
  name: string;
  url: string;
};

export type SupportedChain = {
  id: number;
  name: string;
  rpcUrl: string;
  explorer: SupportedChainExplorer;
  nativeCurrency: {
    name: string;
    symbol: string;
    decimals: number;
  };
  isTestnet: boolean;
  /** Short warning for mainnet / high-risk networks; null for safe testnets. */
  warning: string | null;
  /** When true, UI must not offer this chain until the user acknowledges risks. */
  requiresRiskAcknowledgement: boolean;
};

const FUJI_RPC_DEFAULT = "https://api.avax-test.network/ext/bc/C/rpc";
const AVALANCHE_RPC_DEFAULT = "https://api.avax.network/ext/bc/C/rpc";

function resolveRpcUrl(
  envValue: string | undefined,
  fallback: string,
): string {
  const trimmed = envValue?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

/**
 * Registry order: Fuji first (default), then mainnet.
 * Keep this list small — unsupported chains must be refused explicitly.
 */
export const SUPPORTED_CHAINS: readonly SupportedChain[] = [
  {
    id: 43_113,
    name: "Avalanche Fuji Testnet",
    rpcUrl: resolveRpcUrl(
      process.env.NEXT_PUBLIC_FUJI_RPC_URL,
      FUJI_RPC_DEFAULT,
    ),
    explorer: {
      name: "SnowTrace Fuji",
      url: "https://testnet.snowtrace.io",
    },
    nativeCurrency: {
      name: "Avalanche Fuji",
      symbol: "AVAX",
      decimals: 18,
    },
    isTestnet: true,
    warning: null,
    requiresRiskAcknowledgement: false,
  },
  {
    id: 43_114,
    name: "Avalanche C-Chain",
    rpcUrl: resolveRpcUrl(
      process.env.NEXT_PUBLIC_AVALANCHE_RPC_URL,
      AVALANCHE_RPC_DEFAULT,
    ),
    explorer: {
      name: "SnowTrace",
      url: "https://snowtrace.io",
    },
    nativeCurrency: {
      name: "Avalanche",
      symbol: "AVAX",
      decimals: 18,
    },
    isTestnet: false,
    warning:
      "Mainnet uses real AVAX. Deployments and transactions spend real funds and are irreversible.",
    requiresRiskAcknowledgement: true,
  },
] as const;

export function getSupportedChains(): readonly SupportedChain[] {
  return SUPPORTED_CHAINS;
}

export function getSupportedChain(
  chainId: number,
): SupportedChain | undefined {
  return SUPPORTED_CHAINS.find((chain) => chain.id === chainId);
}

export function isSupportedChain(chainId: number): boolean {
  return getSupportedChain(chainId) !== undefined;
}

/** Primary / default network for ChainPilot. */
export function getDefaultChain(): SupportedChain {
  return SUPPORTED_CHAINS[0];
}

/**
 * Chains the UI may offer for switching.
 * Mainnet stays hidden until the user acknowledges risks.
 */
export function getUiEnabledChains(
  mainnetRiskAcknowledged: boolean,
): readonly SupportedChain[] {
  return SUPPORTED_CHAINS.filter(
    (chain) =>
      !chain.requiresRiskAcknowledgement || mainnetRiskAcknowledged,
  );
}

/** Human-readable list for refusal messages (API + UI). */
export function formatSupportedChainsList(): string {
  return SUPPORTED_CHAINS.map(
    (chain) => `${chain.name} (chain ID ${chain.id})`,
  ).join(", ");
}
