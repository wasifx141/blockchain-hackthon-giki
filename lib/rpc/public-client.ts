/**
 * Public client used by deploy simulation and post-deploy verification.
 * Reads go through /api/rpc so upstream rotation and caching stay server-side.
 */

import { createPublicClient, http, type PublicClient } from "viem";
import {
  avalanche,
  avalancheFuji,
  baseSepolia,
  sepolia,
} from "viem/chains";

import { getSupportedChain } from "@/lib/chains";

const VIEM_CHAIN_BY_ID = {
  [avalancheFuji.id]: avalancheFuji,
  [avalanche.id]: avalanche,
  [sepolia.id]: sepolia,
  [baseSepolia.id]: baseSepolia,
} as const;

export function rpcProxyUrl(chainId: number): string | null {
  if (typeof window === "undefined") return null;
  return `${window.location.origin}/api/rpc/${chainId}`;
}

export function createFallbackPublicClient(
  chainId: number,
): PublicClient | null {
  const entry = getSupportedChain(chainId);
  const url = rpcProxyUrl(chainId);
  if (!entry || !url) return null;

  const base = VIEM_CHAIN_BY_ID[chainId as keyof typeof VIEM_CHAIN_BY_ID];
  const chain = base
    ? {
        ...base,
        name: entry.name,
        rpcUrls: { default: { http: [url] } },
      }
    : {
        id: entry.id,
        name: entry.name,
        nativeCurrency: entry.nativeCurrency,
        rpcUrls: { default: { http: [url] } },
      };

  return createPublicClient({
    chain,
    transport: http(url, {
      timeout: 25_000,
      retryCount: 2,
      retryDelay: 400,
    }),
  }) as PublicClient;
}
