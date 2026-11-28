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

const walletConnectProjectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";

if (!walletConnectProjectId && process.env.NODE_ENV === "development") {
  console.warn(
    "[ChainPilot] NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is missing. " +
      "Get one at https://cloud.walletconnect.com and add it to .env.local",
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
  // Wallet network adds should use the same-origin proxy, not Avalanche's
  // public endpoint. Server render keeps the direct URL (no window).
  const httpUrls =
    typeof window !== "undefined"
      ? [`${window.location.origin}/api/rpc/${entry.id}`]
      : [...entry.rpcUrls];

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
  projectId: walletConnectProjectId || "MISSING_WALLETCONNECT_PROJECT_ID",
  chains: wagmiChains,
  transports,
  ssr: true,
  pollingInterval: 12_000,
});
