/**
 * Ask the connected wallet to use ChainPilot's RPC proxy for this chain.
 * MetaMask's built-in Fuji endpoint (api.avax-test.network) rate-limits
 * eth_estimateGas / eth_getBlockByNumber and that aborts deploy before the
 * transaction is signed.
 */

import { getSupportedChain } from "@/lib/chains";

type Eip1193 = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

export function proxyRpcUrl(chainId: number): string | null {
  if (typeof window === "undefined") return null;
  return `${window.location.origin}/api/rpc/${chainId}`;
}

export async function pointWalletAtProxy(
  provider: Eip1193,
  chainId: number,
): Promise<void> {
  const chain = getSupportedChain(chainId);
  const rpc = proxyRpcUrl(chainId);
  if (!chain || !rpc) return;

  await provider.request({
    method: "wallet_addEthereumChain",
    params: [
      {
        chainId: `0x${chainId.toString(16)}`,
        chainName: chain.name,
        nativeCurrency: chain.nativeCurrency,
        rpcUrls: [rpc],
        blockExplorerUrls: [chain.explorer.url],
      },
    ],
  });
}
