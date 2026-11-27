"use client";

/**
 * Explicit opt-in before Avalanche C-Chain (mainnet) appears in the switcher.
 * Controlled by the parent so acknowledgment state stays single-sourced.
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
    <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 accent-amber-600"
          checked={hydrated ? acknowledged : false}
          disabled={!hydrated}
          onChange={(event) => onAcknowledgedChange(event.target.checked)}
        />
        <span className="leading-6 text-zinc-800 dark:text-zinc-200">
          I understand the risks of{" "}
          <span className="font-medium">{mainnet.name}</span> (real{" "}
          {mainnet.nativeCurrency.symbol}).
        </span>
      </label>
      {mainnet.warning && (
        <p className="text-xs leading-5 text-amber-800 dark:text-amber-200">
          {mainnet.warning} Mainnet is hidden from the network switcher until
          you check this box.
        </p>
      )}
    </div>
  );
}
