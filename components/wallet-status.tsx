"use client";

/**
 * Shows the connected address and active chain for debugging.
 */
import { useAccount, useChainId } from "wagmi";

import { getSupportedChain, isSupportedChain } from "@/lib/chains";

export function WalletStatus() {
  const { address, isConnected, status } = useAccount();
  const chainId = useChainId();

  if (!isConnected || !address) {
    return (
      <dl className="grid gap-1 text-sm text-muted-foreground">
        <div>
          <dt className="inline font-medium text-foreground">
            Status:{" "}
          </dt>
          <dd className="inline">{status}</dd>
        </div>
      </dl>
    );
  }

  const supported = getSupportedChain(chainId);
  const chainLabel = supported
    ? supported.name
    : isSupportedChain(chainId)
      ? `Chain ${chainId}`
      : `Chain ${chainId} (unsupported)`;

  return (
    <dl className="grid gap-2 text-sm">
      <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
        <dt className="font-medium text-foreground">
          Address
        </dt>
        <dd className="break-all font-mono text-foreground">
          {address}
        </dd>
      </div>
      <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
        <dt className="font-medium text-foreground">Chain</dt>
        <dd className="font-mono text-foreground">
          {chainLabel} · ID {chainId}
        </dd>
      </div>
    </dl>
  );
}
