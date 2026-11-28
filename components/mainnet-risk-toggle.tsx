"use client";

/**
 * Explicit opt-in before Avalanche C-Chain (mainnet) appears in the switcher.
 */
import { getSupportedChain } from "@/lib/chains";

const AVALANCHE_MAINNET_ID = 43_114;

type MainnetRiskToggleProps = {
  acknowledged: boolean;
  hydrated: boolean;
  onAcknowledgedChange: (value: boolean) => void;
};

export function MainnetRiskToggle({
  acknowledged,
  hydrated,
  onAcknowledgedChange,
}: MainnetRiskToggleProps) {
  const mainnet = getSupportedChain(AVALANCHE_MAINNET_ID);

  if (!mainnet) {
    return null;
  }

  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 bg-background/40 px-3.5 py-3 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-primary"
        checked={hydrated ? acknowledged : false}
        disabled={!hydrated}
        onChange={(event) => onAcknowledgedChange(event.target.checked)}
      />
      <span className="leading-5 text-muted-foreground">
        Show{" "}
        <span className="font-medium text-foreground">{mainnet.name}</span>{" "}
        (uses real {mainnet.nativeCurrency.symbol}). Only needed for mainnet
        deploys.
      </span>
    </label>
  );
}
