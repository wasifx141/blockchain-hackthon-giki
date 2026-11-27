"use client";

/**
 * Prompts the user to switch their wallet to Avalanche Fuji (43113).
 * Shown when connected on any other chain, or when the wallet reports no chain.
 */
import { useCallback, useState } from "react";
import { useAccount, useChainId, useSwitchChain } from "wagmi";

import { avalancheFuji } from "@/lib/wagmi";

export function SwitchToFuji() {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChain, isPending, error } = useSwitchChain();
  const [localError, setLocalError] = useState<string | null>(null);

  const onFuji = isConnected && chainId === avalancheFuji.id;

  const handleSwitch = useCallback(() => {
    setLocalError(null);
    if (!switchChain) {
      setLocalError(
        "Your wallet does not support programmatic chain switching. Add Avalanche Fuji (43113) manually.",
      );
      return;
    }
    switchChain(
      { chainId: avalancheFuji.id },
      {
        onError: (err) => {
          setLocalError(err.message);
        },
      },
    );
  }, [switchChain]);

  if (!isConnected) {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Connect a wallet to continue. ChainPilot targets Avalanche Fuji only.
      </p>
    );
  }

  if (onFuji) {
    return (
      <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
        Connected to Avalanche Fuji (chain ID {avalancheFuji.id}).
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3">
      <p className="text-sm text-amber-900 dark:text-amber-100">
        Wrong network. ChainPilot requires Avalanche Fuji (chain ID{" "}
        {avalancheFuji.id}). Current chain ID: {chainId || "unknown"}.
      </p>
      <button
        type="button"
        onClick={handleSwitch}
        disabled={isPending}
        className="inline-flex h-10 w-fit items-center justify-center rounded-md bg-amber-600 px-4 text-sm font-medium text-white transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Switching…" : "Switch to Fuji"}
      </button>
      {(localError || error) && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {localError ?? error?.message}
        </p>
      )}
    </div>
  );
}
