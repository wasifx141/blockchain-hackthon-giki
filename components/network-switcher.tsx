"use client";

/**
 * Match the connected wallet to the deploy target chain.
 * Quiet network list — one clear primary action when mismatched.
 */
import { useCallback, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { useAccount, useChainId, useSwitchChain } from "wagmi";

import { MainnetRiskToggle } from "@/components/mainnet-risk-toggle";
import { Button } from "@/components/ui/button";
import {
  getSupportedChain,
  getUiEnabledChains,
  isSupportedChain,
} from "@/lib/chains";
import { useMainnetRiskAck } from "@/lib/use-mainnet-risk-ack";
import { cn } from "@/lib/utils";

type NetworkSwitcherProps = {
  /** Chain the draft will deploy to — wallet must match this. */
  targetChainId?: number;
};

export function NetworkSwitcher({ targetChainId }: NetworkSwitcherProps) {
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
  const target = targetChainId
    ? getSupportedChain(targetChainId)
    : undefined;
  const supported = isSupportedChain(chainId);
  const matchesTarget =
    Boolean(targetChainId) && isConnected && chainId === targetChainId;

  const handleSwitch = useCallback(
    (targetId: number) => {
      setLocalError(null);
      if (!switchChain) {
        setLocalError(
          "Your wallet cannot switch networks automatically. Switch manually in the wallet, then come back.",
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

  if (!isConnected) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Connect your wallet in the top bar, then match it to the deploy
          network.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        className={cn(
          "rounded-xl border px-4 py-3 text-sm",
          matchesTarget
            ? "border-success/30 bg-success/5 text-foreground"
            : "border-amber-500/35 bg-amber-500/10 text-foreground",
        )}
      >
        {matchesTarget && target ? (
          <p className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-success" />
            <span>
              Wallet is on <span className="font-medium">{target.name}</span> —
              ready for this deploy.
            </span>
          </p>
        ) : target ? (
          <div className="space-y-3">
            <p className="leading-6">
              This contract deploys to{" "}
              <span className="font-medium">{target.name}</span>. Your wallet is
              currently on{" "}
              <span className="font-medium">
                {current?.name ?? (supported ? `chain ${chainId}` : "an unsupported network")}
              </span>
              .
            </p>
            <Button
              type="button"
              size="sm"
              className="shadow-button"
              disabled={isPending}
              onClick={() => handleSwitch(target.id)}
            >
              {isPending ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Switching…
                </>
              ) : (
                `Switch wallet to ${target.name}`
              )}
            </Button>
          </div>
        ) : current ? (
          <p>
            Connected to <span className="font-medium">{current.name}</span>.
          </p>
        ) : (
          <p>Unsupported network (ID {chainId || "unknown"}).</p>
        )}
      </div>

      {!mainnetRiskAcknowledged ||
      target?.requiresRiskAcknowledgement ? (
        <MainnetRiskToggle
          acknowledged={mainnetRiskAcknowledged}
          hydrated={hydrated}
          onAcknowledgedChange={setMainnetRiskAcknowledged}
        />
      ) : null}

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          Or pick another supported network
        </p>
        <ul className="overflow-hidden rounded-xl border border-border/70">
          {enabledChains.map((chain) => {
            const active = chain.id === chainId;
            const isTarget = targetChainId === chain.id;
            return (
              <li key={chain.id} className="border-b border-border/60 last:border-b-0">
                <button
                  type="button"
                  onClick={() => handleSwitch(chain.id)}
                  disabled={isPending || active}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors",
                    active
                      ? "bg-primary/10 text-foreground"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                    "disabled:cursor-default",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        active ? "bg-primary" : "bg-border",
                      )}
                    />
                    <span className="truncate font-medium text-foreground">
                      {chain.name}
                    </span>
                    {isTarget ? (
                      <span className="rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                        Deploy target
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                    {active ? "Current" : isPending ? "…" : chain.id}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {(localError || error) && (
        <p className="text-sm text-destructive" role="alert">
          {localError ?? error?.message}
        </p>
      )}
    </div>
  );
}
