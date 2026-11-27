"use client";

/**
 * Switch the wallet among UI-enabled supported chains.
 * Mainnet appears only after risk acknowledgment.
 */
import { useCallback, useState } from "react";
import { useAccount, useChainId, useSwitchChain } from "wagmi";

import { MainnetRiskToggle } from "@/components/mainnet-risk-toggle";
import {
  formatSupportedChainsList,
  getSupportedChain,
  getUiEnabledChains,
  isSupportedChain,
} from "@/lib/chains";
import { useMainnetRiskAck } from "@/lib/use-mainnet-risk-ack";

export function NetworkSwitcher() {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChain, isPending, error } = useSwitchChain();
  const {
    mainnetRiskAcknowledged,
    setMainnetRiskAcknowledged,
    hydrated,
  } = useMainnetRiskAck();
  const [localError, setLocalError] = useState<string | null>(null);

  const enabledChains = getUiEnabledChains(
    hydrated ? mainnetRiskAcknowledged : false,
  );
  const current = getSupportedChain(chainId);
  const supported = isSupportedChain(chainId);
  const onEnabledChain =
    isConnected && enabledChains.some((chain) => chain.id === chainId);

  const handleSwitch = useCallback(
    (targetId: number) => {
      setLocalError(null);
      if (!switchChain) {
        setLocalError(
          "Your wallet does not support programmatic chain switching. Add the network manually.",
        );
        return;
      }
      switchChain(
        { chainId: targetId },
        {
          onError: (err) => {
            setLocalError(err.message);
          },
        },
      );
    },
    [switchChain],
  );

  const riskToggle = (
    <MainnetRiskToggle
      acknowledged={mainnetRiskAcknowledged}
      hydrated={hydrated}
      onAcknowledgedChange={setMainnetRiskAcknowledged}
    />
  );

  if (!isConnected) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Connect a wallet to continue. Supported networks:{" "}
          {formatSupportedChainsList()}.
        </p>
        {riskToggle}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {riskToggle}

      {onEnabledChain && current && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          Connected to {current.name} (chain ID {current.id}).
          {current.warning ? ` ${current.warning}` : null}
        </div>
      )}

      {isConnected && supported && !onEnabledChain && current && (
        <div className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
          <p>
            You are on {current.name}, but mainnet is locked until you
            acknowledge the risks above (or switch to a testnet).
          </p>
        </div>
      )}

      {isConnected && !supported && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          Unsupported chain (ID {chainId || "unknown"}). ChainPilot only
          supports: {formatSupportedChainsList()}.
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
          Switch network
        </p>
        <div className="flex flex-wrap gap-2">
          {enabledChains.map((chain) => {
            const active = chain.id === chainId;
            return (
              <button
                key={chain.id}
                type="button"
                onClick={() => handleSwitch(chain.id)}
                disabled={isPending || active}
                className="inline-flex h-10 items-center justify-center rounded-md bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
              >
                {active
                  ? `On ${chain.name}`
                  : isPending
                    ? "Switching…"
                    : `Switch to ${chain.name}`}
              </button>
            );
          })}
        </div>
      </div>

      {(localError || error) && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {localError ?? error?.message}
        </p>
      )}
    </div>
  );
}
