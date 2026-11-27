"use client";

/**
 * Dashboard entry for deterministic cross-chain conversion (no AI).
 * Loads stored Solidity → locked /deploy draft → existing Phase 5 gates.
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { startCrossChainDeploy } from "@/lib/conversion";
import {
  getConversionTargetChains,
  getSupportedChain,
  type SupportedChain,
} from "@/lib/chains";
import {
  hasConvertibleSource,
  type DeploymentRecord,
} from "@/lib/deployments/types";

type DeployToOtherChainProps = {
  record: DeploymentRecord;
};

export function DeployToOtherChain({ record }: DeployToOtherChainProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [targetChainId, setTargetChainId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canConvert = hasConvertibleSource(record);
  const sourceChain = getSupportedChain(record.chainId);
  const targets = useMemo(
    () => getConversionTargetChains(record.chainId),
    [record.chainId],
  );

  const selectedTarget: SupportedChain | undefined =
    targetChainId !== null
      ? targets.find((c) => c.id === targetChainId)
      : undefined;

  function handleOpen() {
    setError(null);
    setBusy(false);
    const first = targets[0];
    setTargetChainId(first?.id ?? null);
    setOpen(true);
  }

  function handleCancel() {
    setOpen(false);
    setError(null);
    setBusy(false);
  }

  function handleConfirm() {
    setError(null);
    if (targetChainId === null) {
      setError("Choose a target chain.");
      return;
    }

    setBusy(true);
    const result = startCrossChainDeploy({
      record,
      targetChainId,
    });

    if (!result.ok) {
      setBusy(false);
      setError(result.error.message);
      return;
    }

    router.push("/deploy");
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          disabled={!canConvert || targets.length === 0}
          onClick={handleOpen}
          title={
            !canConvert
              ? "Source not stored for this deployment. Redeploy once from /chat → /deploy to enable conversion."
              : targets.length === 0
                ? "No other conversion target chains available."
                : "Deploy the same Solidity on another testnet (no AI rewrite)."
          }
          className="inline-flex h-9 items-center justify-center rounded-md border border-sky-500/50 px-3 text-xs font-medium text-sky-950 disabled:cursor-not-allowed disabled:opacity-50 dark:text-sky-100"
        >
          Deploy to another chain
        </button>
        {!canConvert ? (
          <p className="text-[11px] leading-5 text-zinc-500">
            Source not stored — redeploy once from /chat → /deploy to enable
            conversion.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-3 text-sm text-sky-950 dark:text-sky-100">
      <p className="font-medium">Deploy to another chain</p>
      <p className="leading-6">
        Same contract logic will be compiled for the target chain. Source is not
        rewritten by AI. You will pay gas on the target network.
      </p>

      <dl className="grid gap-1.5 text-xs">
        <div>
          <dt className="inline font-medium uppercase tracking-wide opacity-70">
            Contract{" "}
          </dt>
          <dd className="inline font-mono">{record.contractName}</dd>
        </div>
        <div>
          <dt className="inline font-medium uppercase tracking-wide opacity-70">
            From{" "}
          </dt>
          <dd className="inline">
            {sourceChain?.name ?? `Chain ${record.chainId}`}{" "}
            <span className="font-mono opacity-70">({record.chainId})</span>
          </dd>
        </div>
        <div>
          <dt className="inline font-medium uppercase tracking-wide opacity-70">
            Address{" "}
          </dt>
          <dd className="inline break-all font-mono opacity-90">
            {record.address}
          </dd>
        </div>
      </dl>

      <label className="flex flex-col gap-1.5 text-xs">
        <span className="font-medium uppercase tracking-wide opacity-70">
          Target chain
        </span>
        <select
          value={targetChainId ?? ""}
          onChange={(e) => setTargetChainId(Number(e.target.value))}
          disabled={busy || targets.length === 0}
          className="h-9 rounded-md border border-sky-500/40 bg-white px-2 text-sm text-zinc-900 outline-none disabled:opacity-60 dark:bg-zinc-950 dark:text-zinc-100"
        >
          {targets.length === 0 ? (
            <option value="">No targets available</option>
          ) : (
            targets.map((chain) => (
              <option key={chain.id} value={chain.id}>
                {chain.name} ({chain.id})
              </option>
            ))
          )}
        </select>
      </label>

      {selectedTarget?.faucetUrl ? (
        <p className="text-[11px] leading-5 opacity-90">
          Need {selectedTarget.nativeCurrency.symbol}?{" "}
          <a
            href={selectedTarget.faucetUrl}
            target="_blank"
            rel="noreferrer"
            className="font-medium underline underline-offset-2"
          >
            Open faucet
          </a>
        </p>
      ) : null}

      {error ? (
        <p className="text-sm text-red-700 dark:text-red-300" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || targetChainId === null}
          onClick={handleConfirm}
          className="inline-flex h-9 items-center justify-center rounded-md bg-sky-800 px-3 text-xs font-medium text-white disabled:opacity-50"
        >
          {busy ? "Preparing…" : "Continue to /deploy"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleCancel}
          className="inline-flex h-9 items-center justify-center rounded-md border border-zinc-400/50 px-3 text-xs font-medium"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
