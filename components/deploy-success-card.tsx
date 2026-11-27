"use client";

/**
 * Shown only after receipt success + getCode + owner() verification.
 * Immediately surfaces the integration pack so vibe-coders can wire the contract.
 */
import Link from "next/link";

import { IntegrationPackPanel } from "@/components/integration-pack-panel";
import type { DeploymentRecord } from "@/lib/client/deployment-history";
import { useCopiedState } from "@/lib/client/use-copied-state";
import { getSupportedChain } from "@/lib/chains";

type DeploySuccessCardProps = {
  record: DeploymentRecord;
  ownerAddress: string;
};

export function DeploySuccessCard({
  record,
  ownerAddress,
}: DeploySuccessCardProps) {
  const chain = getSupportedChain(record.chainId);
  const explorerAddress = chain
    ? `${chain.explorer.url}/address/${record.address}`
    : null;
  const explorerTx = chain
    ? `${chain.explorer.url}/tx/${record.txHash}`
    : null;
  const { copy, isCopied } = useCopiedState();

  return (
    <div className="flex flex-col gap-5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-4 text-sm text-emerald-950 dark:text-emerald-100">
      <div className="flex flex-col gap-3">
        <p className="text-base font-semibold">Verified deployment</p>
        <p className="leading-6">
          {record.contractName} is live on{" "}
          {chain?.name ?? `chain ${record.chainId}`}. Receipt, bytecode, and{" "}
          <code className="font-mono text-xs">owner()</code> all checked out.
          Grab the integration pack below, then manage this deploy on the
          dashboard.
        </p>

        <dl className="grid gap-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide opacity-80">
              Address
            </dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-2">
              <span className="break-all font-mono text-xs">{record.address}</span>
              <button
                type="button"
                onClick={() => void copy("address", record.address)}
                className="rounded-md border border-emerald-700/30 px-2 py-0.5 text-xs font-medium hover:bg-emerald-500/20 dark:border-emerald-300/30"
              >
                {isCopied("address") ? "Copied" : "Copy"}
              </button>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide opacity-80">
              Owner
            </dt>
            <dd className="mt-0.5 break-all font-mono text-xs">{ownerAddress}</dd>
          </div>
          {record.summary ? (
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide opacity-80">
                Summary
              </dt>
              <dd className="mt-0.5 leading-6">{record.summary}</dd>
            </div>
          ) : null}
        </dl>

        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center justify-center rounded-md bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            Open dashboard
          </Link>
          {explorerAddress ? (
            <a
              href={explorerAddress}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center font-medium underline underline-offset-2"
            >
              View on {chain?.explorer.name ?? "explorer"}
            </a>
          ) : null}
          {explorerTx ? (
            <a
              href={explorerTx}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center font-medium underline underline-offset-2"
            >
              View transaction
            </a>
          ) : null}
          <Link
            href="/"
            className="inline-flex h-9 items-center font-medium underline underline-offset-2"
          >
            Verify owner() on home
          </Link>
        </div>
      </div>

      <div className="rounded-lg border border-emerald-700/20 bg-white/70 px-3 py-3 text-zinc-900 dark:border-emerald-300/20 dark:bg-zinc-950/60 dark:text-zinc-100">
        <IntegrationPackPanel record={record} compact />
      </div>
    </div>
  );
}
