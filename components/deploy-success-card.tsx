"use client";

/**
 * Shown only after receipt success + getCode + owner() verification.
 * Immediately surfaces the integration pack so vibe-coders can wire the contract.
 */
import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  BadgeCheck,
  Copy,
  ExternalLink,
  LayoutDashboard,
  ShieldCheck,
  Workflow,
} from "lucide-react";

import { IntegrationPackPanel } from "@/components/integration-pack-panel";
import { VerifyOnExplorerButton } from "@/components/verify-on-explorer-button";
import type { DeploymentRecord } from "@/lib/deployments/types";
import { useCopiedState } from "@/lib/client/use-copied-state";
import { getSupportedChain } from "@/lib/chains";

type DeploySuccessCardProps = {
  record: DeploymentRecord;
  ownerAddress: string;
  /** Shown when the deploy saved but the MCP session could not be marked. */
  statusNote?: string | null;
};

export function DeploySuccessCard({
  record: initialRecord,
  ownerAddress,
  statusNote,
}: DeploySuccessCardProps) {
  const [record, setRecord] = useState(initialRecord);
  const chain = getSupportedChain(record.chainId);
  const explorerAddress = chain
    ? `${chain.explorer.url}/address/${record.address}`
    : null;
  const explorerTx = chain
    ? `${chain.explorer.url}/tx/${record.txHash}`
    : null;
  const { copy, isCopied } = useCopiedState();

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
      className="flex flex-col gap-5"
    >
      <div className="glass relative overflow-hidden rounded-2xl border shadow-elevated">
        <div className="pointer-events-none absolute inset-0 bg-hero-glow opacity-50" />
        <div className="relative flex flex-col gap-5 p-6 md:p-7">
          <div className="flex items-start gap-3">
            <span className="grid size-11 place-items-center rounded-full border border-success/40 bg-success/15 text-success shadow-[0_0_0_6px_color-mix(in_oklab,var(--success)_12%,transparent)]">
              <BadgeCheck className="animate-pop size-5" />
            </span>
            <div>
              <p className="text-lg font-semibold text-foreground">
                Verified deployment
              </p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                <span className="font-medium text-foreground">
                  {record.contractName}
                </span>{" "}
                is live on {chain?.name ?? `chain ${record.chainId}`}. Receipt,
                bytecode, and{" "}
                <code className="font-mono text-xs">owner()</code> all checked
                out.
              </p>
              {statusNote ? (
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {statusNote}
                </p>
              ) : null}
            </div>
          </div>

          <dl className="grid gap-3 rounded-xl border border-border/50 bg-background/40 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Address
              </dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                <span className="break-all font-mono text-xs text-foreground">
                  {record.address}
                </span>
                <button
                  type="button"
                  onClick={() => void copy("address", record.address)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <Copy className="size-3" />
                  {isCopied("address") ? "Copied" : "Copy"}
                </button>
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Owner
              </dt>
              <dd className="mt-1 break-all font-mono text-xs text-foreground">
                {ownerAddress}
              </dd>
            </div>
            {record.summary ? (
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Summary
                </dt>
                <dd className="mt-1 text-sm leading-6 text-foreground">
                  {record.summary}
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/deployments"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-button hover:bg-primary/90"
            >
              <LayoutDashboard className="size-3.5" />
              View deployments
            </Link>
            {record.simulation ? (
              <Link
                href={`/simulate?deploymentId=${encodeURIComponent(record.id)}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                <Workflow className="size-3.5" />
                View simulation
              </Link>
            ) : null}
            {explorerAddress ? (
              <a
                href={explorerAddress}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                <ExternalLink className="size-3.5" />
                {chain?.explorer.name ?? "Explorer"}
              </a>
            ) : null}
            {explorerTx ? (
              <a
                href={explorerTx}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Transaction
              </a>
            ) : null}
            <Link
              href="/settings?tab=verify"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
            >
              <ShieldCheck className="size-3.5" />
              Verify owner()
            </Link>
          </div>

          <VerifyOnExplorerButton
            record={record}
            variant="button"
            onUpdated={setRecord}
          />
        </div>
      </div>

      <div className="glass rounded-2xl border p-4 shadow-soft md:p-5">
        <IntegrationPackPanel record={record} compact />
      </div>
    </motion.div>
  );
}
