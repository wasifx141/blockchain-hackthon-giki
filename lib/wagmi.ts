/**
 * RainbowKit + wagmi config for ChainPilot.
 * Chains and RPCs come from lib/chains.ts (single source of truth).
 * Browser reads go through /api/rpc so public Fuji rate limits are handled server-side.
 */
import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { type Chain, http } from "viem";
import {
  avalanche,
  avalancheFuji,
  baseSepolia,
  sepolia,
} from "wagmi/chains";

import {
  getSupportedChains,
  type SupportedChain,
} from "@/lib/chains";

/**
 * Reown documents this public projectId for localhost-only development.
 * Create your own at https://dashboard.reown.com for anything beyond local.
 * @see https://docs.reown.com/appkit/react/core/installation
 */
const REOWN_LOCALHOST_PROJECT_ID = "b56e18d47c72ab683b10814fe9495694";

const configuredProjectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim() ?? "";

const walletConnectProjectId =
  configuredProjectId || REOWN_LOCALHOST_PROJECT_ID;

if (!configuredProjectId && process.env.NODE_ENV === "development") {
  console.warn(
    "[ChainPilot] NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is unset; " +
      "using Reown's public localhost projectId. " +
      "Get your own at https://dashboard.reown.com for production.",
  );
}

const WAGMI_BASE_BY_ID: Partial<Record<number, Chain>> = {
  [avalancheFuji.id]: avalancheFuji,
  [avalanche.id]: avalanche,
  [sepolia.id]: sepolia,
  [baseSepolia.id]: baseSepolia,
};

/**
 * Map a registry entry to a wagmi/viem Chain, overlaying our RPC + explorer.
 */
function toWagmiChain(entry: SupportedChain): Chain {
  const base = WAGMI_BASE_BY_ID[entry.id];
  // Real public RPCs. MetaMask prices and broadcasts on these.
  // Do not point the wallet at localhost — it stays "connecting" and then
  // rejects EIP-1559 fields.
  const httpUrls = [...entry.rpcUrls];

  if (base) {
    return {
      ...base,
      name: entry.name,
      nativeCurrency: entry.nativeCurrency,
      rpcUrls: {
        default: { http: httpUrls },
      },
      blockExplorers: {
        default: {
          name: entry.explorer.name,
          url: entry.explorer.url,
        },
      },
      testnet: entry.isTestnet,
    };
  }

  return {
    id: entry.id,
    name: entry.name,
    nativeCurrency: entry.nativeCurrency,
    rpcUrls: {
      default: { http: httpUrls },
    },
    blockExplorers: {
      default: {
        name: entry.explorer.name,
        url: entry.explorer.url,
      },
    },
    testnet: entry.isTestnet,
  };
}

function getWagmiChains(): [Chain, ...Chain[]] {
  const chains = getSupportedChains().map(toWagmiChain);
  if (chains.length === 0) {
    throw new Error("ChainPilot requires at least one supported chain");
  }
  return chains as [Chain, ...Chain[]];
}

function transportForChain(entry: SupportedChain) {
  // Client bundle: same-origin proxy (rotates upstreams, caches hot reads).
  // Server render: direct healthy upstream. No RPC calls happen during SSR.
  const url =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/rpc/${entry.id}`
      : entry.rpcUrls[0];

  return http(url, {
    timeout: 25_000,
    retryCount: 2,
    retryDelay: 500,
  });
}

const wagmiChains = getWagmiChains();

const transports = Object.fromEntries(
  getSupportedChains().map((chain) => [chain.id, transportForChain(chain)]),
) as Record<(typeof wagmiChains)[number]["id"], ReturnType<typeof transportForChain>>;

export const config = getDefaultConfig({
  appName: "ChainPilot",
  projectId: walletConnectProjectId,
  chains: wagmiChains,
  transports,
  ssr: true,
  pollingInterval: 12_000,
});
