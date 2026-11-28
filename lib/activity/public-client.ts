/**
 * Server-only public client for activity indexing.
 * Uses chain registry RPCs directly (not the browser /api/rpc proxy).
 */

import {
  createPublicClient,
  fallback,
  http,
  type Chain,
  type PublicClient,
} from "viem";
import {
  avalanche,
  avalancheFuji,
  baseSepolia,
  sepolia,
} from "viem/chains";

import { getSupportedChain } from "@/lib/chains";

const VIEM_CHAIN_BY_ID: Record<number, Chain> = {
  [avalancheFuji.id]: avalancheFuji,
  [avalanche.id]: avalanche,
  [sepolia.id]: sepolia,
  [baseSepolia.id]: baseSepolia,
};

function resolveViemChain(chainId: number): Chain | null {
  const entry = getSupportedChain(chainId);
  if (!entry) return null;

  const rpcUrls = entry.rpcUrls.length > 0 ? entry.rpcUrls : [entry.rpcUrl];
  const base = VIEM_CHAIN_BY_ID[chainId];
  if (base) {
    return {
      ...base,
      name: entry.name,
      rpcUrls: { default: { http: [...rpcUrls] } },
    };
  }

  return {
    id: entry.id,
    name: entry.name,
    nativeCurrency: entry.nativeCurrency,
    rpcUrls: { default: { http: [...rpcUrls] } },
  };
}

/**
 * Build a viem PublicClient with fallback transports across registry RPCs.
 * Returns null when the chain is unsupported or has no RPC URLs.
 */
export function createActivityPublicClient(
  chainId: number,
): PublicClient | null {
  const entry = getSupportedChain(chainId);
  const chain = resolveViemChain(chainId);
  if (!entry || !chain) return null;

  const urls =
    entry.rpcUrls.length > 0 ? [...entry.rpcUrls] : [entry.rpcUrl];
  if (urls.length === 0) return null;

  const transport =
    urls.length === 1
      ? http(urls[0], { timeout: 25_000, retryCount: 2, retryDelay: 400 })
      : fallback(
          urls.map((url) =>
            http(url, { timeout: 25_000, retryCount: 1, retryDelay: 400 }),
          ),
        );

  return createPublicClient({
    chain,
    transport,
  }) as PublicClient;
}
