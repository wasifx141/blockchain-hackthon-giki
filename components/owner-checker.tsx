"use client";

/**
 * Paste a deployed SimpleVault address and read owner() on the active
 * supported chain. Compares the result to the connected wallet address.
 */
import { useMemo, useState } from "react";
import {
  isAddress,
  isAddressEqual,
  type Address,
  getAddress,
} from "viem";
import { useAccount, useChainId, useReadContract } from "wagmi";

import { simpleVaultAbi } from "@/lib/abis/simple-vault";
import {
  formatSupportedChainsList,
  getSupportedChain,
  isSupportedChain,
} from "@/lib/chains";

function normalizeAddressInput(raw: string): Address | null {
  const trimmed = raw.trim();
  if (!isAddress(trimmed)) {
    return null;
  }
  return getAddress(trimmed);
}

export function OwnerChecker() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const [input, setInput] = useState("");

  const contractAddress = useMemo(
    () => normalizeAddressInput(input),
    [input],
  );

  const currentChain = getSupportedChain(chainId);
  const onSupportedChain = isConnected && isSupportedChain(chainId);
  const canQuery = Boolean(contractAddress) && onSupportedChain;

  const {
    data: onChainOwner,
    error,
    isFetching,
    isError,
    refetch,
  } = useReadContract({
    address: contractAddress ?? undefined,
    abi: simpleVaultAbi,
    functionName: "owner",
    chainId: onSupportedChain ? chainId : undefined,
    query: {
      enabled: canQuery,
      retry: false,
    },
  });

  const comparison = useMemo(() => {
    if (!address || !onChainOwner) {
      return null;
    }
    return isAddressEqual(address, onChainOwner) ? "match" : "mismatch";
  }, [address, onChainOwner]);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-6 text-muted-foreground">
        After you deploy with Foundry, paste the contract address here. We call{" "}
        <code className="rounded bg-muted px-1 font-mono text-xs bg-muted">
          owner()
        </code>{" "}
        on your current supported network and compare it to your connected
        wallet.
      </p>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-foreground">
          Contract address
        </span>
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="0x…"
          spellCheck={false}
          autoComplete="off"
          className="h-11 rounded-md border border-border bg-card px-3 font-mono text-sm text-foreground outline-none ring-ring placeholder:text-muted-foreground focus:ring-2"
        />
      </label>

      {input.trim().length > 0 && !contractAddress && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          Enter a valid Ethereum address (0x + 40 hex chars).
        </p>
      )}

      {!isConnected && (
        <p className="text-sm text-muted-foreground">
          Connect a wallet to compare against{" "}
          <code className="font-mono text-xs">owner()</code>.
        </p>
      )}

      {isConnected && !onSupportedChain && (
        <p className="text-sm text-amber-800 dark:text-amber-200">
          Switch to a supported ChainPilot network before reading the contract.
          Supported: {formatSupportedChainsList()}.
        </p>
      )}

      {canQuery && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-foreground">
              On-chain owner()
              {currentChain ? ` · ${currentChain.name}` : null}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="text-xs font-medium text-muted-foreground underline-offset-2 hover:underline disabled:opacity-50 dark:text-muted-foreground"
            >
              {isFetching ? "Reading…" : "Refresh"}
            </button>
          </div>

          {isFetching && !onChainOwner && (
            <p className="font-mono text-sm text-muted-foreground">
              Reading {currentChain?.name ?? "chain"}…
            </p>
          )}

          {isError && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              Could not read owner(). Is this a SimpleVault (or Ownable)
              contract on {currentChain?.name ?? "this chain"}?
              {error?.message ? ` (${error.message})` : null}
            </p>
          )}

          {onChainOwner && (
            <>
              <p className="break-all font-mono text-sm text-foreground">
                {onChainOwner}
              </p>
              {comparison === "match" && (
                <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200">
                  Match — owner() equals your connected wallet.
                </p>
              )}
              {comparison === "mismatch" && (
                <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
                  Mismatch — owner() is not your connected wallet. Confirm you
                  deployed with this account’s private key.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
