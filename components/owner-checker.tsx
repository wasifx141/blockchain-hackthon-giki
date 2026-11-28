"use client";

/**
 * Paste a deployed Ownable/SimpleVault address and read owner() on the
 * active supported chain. Compares the result to the connected wallet.
 */
import { useMemo, useState } from "react";
import {
  isAddress,
  isAddressEqual,
  type Address,
  getAddress,
} from "viem";
import { useAccount, useChainId, useReadContract } from "wagmi";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { simpleVaultAbi } from "@/lib/abis/simple-vault";
import {
  formatSupportedChainsList,
  getSupportedChain,
  isSupportedChain,
} from "@/lib/chains";
import { cn } from "@/lib/utils";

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
    <div className="flex flex-col gap-5">
      <div className="space-y-2">
        <Label htmlFor="owner-check-address">Contract address</Label>
        <Input
          id="owner-check-address"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="0x…"
          spellCheck={false}
          autoComplete="off"
          className="h-11 font-mono text-sm"
        />
      </div>

      {input.trim().length > 0 && !contractAddress && (
        <p className="text-sm text-destructive" role="alert">
          Enter a valid address (0x + 40 hex characters).
        </p>
      )}

      {!isConnected && (
        <p className="text-sm text-muted-foreground">
          Connect a wallet above to compare against{" "}
          <code className="font-mono text-xs">owner()</code>.
        </p>
      )}

      {isConnected && !onSupportedChain && (
        <p
          className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100"
          role="status"
        >
          Switch to a supported network in the top bar before reading the
          contract. Supported: {formatSupportedChainsList()}.
        </p>
      )}

      {canQuery && (
        <div className="flex flex-col gap-3 rounded-xl border bg-background/60 px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-foreground">
              On-chain owner()
              {currentChain ? ` · ${currentChain.name}` : null}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-8 gap-1.5 text-xs text-muted-foreground"
            >
              <RefreshCw
                className={cn("size-3", isFetching && "animate-spin")}
              />
              {isFetching ? "Reading…" : "Refresh"}
            </Button>
          </div>

          {isFetching && !onChainOwner && (
            <p className="font-mono text-sm text-muted-foreground">
              Reading {currentChain?.name ?? "chain"}…
            </p>
          )}

          {isError && (
            <p className="text-sm text-destructive" role="alert">
              Could not read owner(). Is this an Ownable contract on{" "}
              {currentChain?.name ?? "this chain"}?
              {error?.message ? ` (${error.message})` : null}
            </p>
          )}

          {onChainOwner && (
            <>
              <p className="break-all font-mono text-sm text-foreground">
                {onChainOwner}
              </p>
              {comparison === "match" && (
                <p className="rounded-xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
                  Match — owner() equals your connected wallet.
                </p>
              )}
              {comparison === "mismatch" && (
                <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
                  Mismatch — owner() is not your connected wallet. Confirm you
                  deployed with this account.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
