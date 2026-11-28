"use client";

/**
 * Elevated deployment detail sheet with live pause / archive / delete actions.
 */
import { useEffect, useState, type ReactNode } from "react";
import {
  Archive,
  Copy,
  ExternalLink,
  Pause,
  Play,
  Trash2,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import type { Hex } from "viem";

import { StatusBadge } from "@/components/app/status-badge";
import {
  DeploymentArchiveDialog,
  DeploymentDeleteDialog,
} from "@/components/deployment-action-dialogs";
import { DeployToOtherChain } from "@/components/deploy-to-other-chain";
import { IntegrationPackPanel } from "@/components/integration-pack-panel";
import { ContractTryPanel } from "@/components/contract-try-panel";
import { VerifyOnExplorerButton } from "@/components/verify-on-explorer-button";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatRelativeTime } from "@/lib/client/format-relative-time";
import { useCopiedState } from "@/lib/client/use-copied-state";
import { useDeploymentActions } from "@/lib/client/use-deployment-actions";
import { getSupportedChain } from "@/lib/chains";
import type { DeploymentRecord } from "@/lib/deployments/types";
import type { DeploymentStatus } from "@/lib/deployments/types";

type DeploymentDetailSheetProps = {
  record: DeploymentRecord | null;
  walletAddress: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
  /** Optional: open with archive/delete confirm already expanded. */
  initialAction?: "archive" | "delete" | null;
};

export function DeploymentDetailSheet({
  record,
  walletAddress,
  open,
  onOpenChange,
  onChanged,
  initialAction = null,
}: DeploymentDetailSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto border-l sm:max-w-lg">
        {record ? (
          <DeploymentDetailBody
            key={`${record.id}-${initialAction ?? "view"}`}
            record={record}
            walletAddress={walletAddress}
            onChanged={onChanged}
            initialAction={initialAction}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function DeploymentDetailBody({
  record: initialRecord,
  walletAddress,
  onChanged,
  initialAction,
  onClose,
}: {
  record: DeploymentRecord;
  walletAddress: string;
  onChanged: () => void;
  initialAction: "archive" | "delete" | null;
  onClose: () => void;
}) {
  const { copy, isCopied } = useCopiedState();
  const [showPack, setShowPack] = useState(false);
  const [record, setRecord] = useState(initialRecord);
  const actions = useDeploymentActions({
    record,
    walletAddress,
    onChanged,
  });

  const chain = getSupportedChain(record.chainId);
  const explorerTx = chain
    ? `${chain.explorer.url}/tx/${record.txHash}`
    : null;

  const badgeStatus: DeploymentStatus =
    actions.status === "unknown" ? record.status : actions.status;

  useEffect(() => {
    if (initialAction === "archive") {
      actions.openArchive();
    } else if (initialAction === "delete") {
      actions.openDelete();
    }
    // Mount-only intent from the row menu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <SheetHeader className="space-y-3 border-b border-border/60 pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle className="text-xl">{record.contractName}</SheetTitle>
          <StatusBadge status={badgeStatus} />
        </div>
        <SheetDescription className="text-sm leading-6">
          {record.summary?.trim() ||
            `Verified deploy on ${chain?.name ?? `chain ${record.chainId}`}.`}
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-6 px-1 pb-8 pt-2">
        <dl className="grid gap-0 overflow-hidden rounded-2xl border border-border/60 bg-background/40 sm:grid-cols-2">
          <DetailField
            label="Address"
            className="sm:col-span-2"
            mono
            value={record.address}
            action={
              <button
                type="button"
                onClick={() => void copy("address", record.address)}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <Copy className="size-3" />
                {isCopied("address") ? "Copied" : "Copy"}
              </button>
            }
          />
          <DetailField
            label="Network"
            value={`${chain?.name ?? "Unknown"} · ${record.chainId}`}
          />
          <DetailField
            label="Deployed"
            value={formatRelativeTime(record.timestamp)}
          />
          <DetailField
            label="Owner"
            className="sm:col-span-2"
            mono
            value={record.ownerAddress}
          />
          <DetailField
            label="Tx hash"
            className="sm:col-span-2"
            mono
            value={record.txHash}
            action={
              <button
                type="button"
                onClick={() => void copy("tx", record.txHash)}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <Copy className="size-3" />
                {isCopied("tx") ? "Copied" : "Copy"}
              </button>
            }
          />
          {record.originalDeploymentId ? (
            <DetailField
              label="Converted from"
              className="sm:col-span-2"
              mono
              value={record.originalDeploymentId}
            />
          ) : null}
        </dl>

        {!actions.archived && actions.ownerLoading ? (
          <p className="text-xs text-muted-foreground">Checking owner…</p>
        ) : null}
        {!actions.archived &&
        actions.isConnected &&
        !actions.onCorrectChain ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-100">
            <span>
              Switch to {actions.chain?.name ?? `chain ${record.chainId}`} to
              pause.
            </span>
            {actions.chain ? (
              <button
                type="button"
                disabled={actions.isSwitching}
                onClick={actions.switchToDeployChain}
                className="font-medium underline underline-offset-2"
              >
                {actions.isSwitching ? "Switching…" : "Switch network"}
              </button>
            ) : null}
          </div>
        ) : null}

        {actions.actionError ? (
          <p
            className="rounded-xl border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            role="alert"
          >
            {actions.actionError}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {!actions.archived ? (
            <Button
              size="sm"
              onClick={actions.pauseToggle}
              disabled={
                !actions.canControl ||
                actions.pausedLoading ||
                actions.paused === undefined
              }
              className="shadow-button"
            >
              {actions.busy && actions.pendingAction ? (
                actions.pendingAction === "pause" ? (
                  "Pausing…"
                ) : (
                  "Unpausing…"
                )
              ) : actions.paused === true ? (
                <>
                  <Play className="size-3.5" /> Unpause
                </>
              ) : (
                <>
                  <Pause className="size-3.5" /> Pause
                </>
              )}
            </Button>
          ) : null}

          {actions.archived ? (
            <Button
              size="sm"
              variant="outline"
              disabled={actions.patchBusy}
              onClick={() => void actions.unarchive()}
            >
              <Play className="size-3.5" /> Unarchive
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={actions.patchBusy}
              onClick={actions.openArchive}
            >
              <Archive className="size-3.5" /> Archive
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            disabled={actions.patchBusy}
            onClick={actions.openDelete}
            className="border-destructive/40 text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="size-3.5" /> Delete
          </Button>

          {actions.explorerUrl ? (
            <Button size="sm" variant="outline" asChild>
              <a href={actions.explorerUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" /> Explorer
              </a>
            </Button>
          ) : null}
          {explorerTx ? (
            <Button size="sm" variant="outline" asChild>
              <a href={explorerTx} target="_blank" rel="noreferrer">
                Transaction
              </a>
            </Button>
          ) : null}
          {record.simulation ? (
            <Button size="sm" variant="outline" asChild>
              <Link
                href={`/simulate?deploymentId=${encodeURIComponent(record.id)}`}
              >
                <Workflow className="size-3.5" /> View simulation
              </Link>
            </Button>
          ) : null}
        </div>

        <VerifyOnExplorerButton
          record={record}
          size="sm"
          onUpdated={(next) => {
            setRecord(next);
            onChanged();
          }}
        />

        <ContractTryPanel record={record} />

        {actions.writeHash ? (
          <p className="break-all font-mono text-[11px] text-muted-foreground">
            Tx {(actions.writeHash as Hex).slice(0, 18)}…
          </p>
        ) : null}

        {actions.showArchive ? (
          <DeploymentArchiveDialog
            balanceLoading={actions.balanceLoading}
            contractBalance={actions.contractBalance}
            archiveAck={actions.archiveAck}
            onArchiveAckChange={actions.setArchiveAck}
            busy={actions.patchBusy}
            onConfirm={() => void actions.confirmArchive()}
            onCancel={actions.closeArchive}
          />
        ) : null}

        {actions.showDelete ? (
          <DeploymentDeleteDialog
            balanceLoading={actions.balanceLoading}
            contractBalance={actions.contractBalance}
            deleteAck={actions.deleteAck}
            onDeleteAckChange={actions.setDeleteAck}
            busy={actions.patchBusy}
            onConfirm={() => {
              void (async () => {
                const ok = await actions.confirmDelete();
                if (ok) onClose();
              })();
            }}
            onCancel={actions.closeDelete}
          />
        ) : null}

        {!actions.archived ? <DeployToOtherChain record={record} /> : null}

        <div className="space-y-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowPack((v) => !v)}
          >
            {showPack ? "Hide integration pack" : "View integration pack"}
          </Button>
          {showPack ? (
            <div className="rounded-2xl border border-border/60 bg-background/40 p-4">
              <IntegrationPackPanel record={record} compact />
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

function DetailField({
  label,
  value,
  mono,
  className,
  action,
}: {
  label: string;
  value: string;
  mono?: boolean;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <div
      className={`border-b border-border/40 px-4 py-3.5 sm:border-r sm:[&:nth-child(2n)]:border-r-0 ${className ?? ""}`}
    >
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 flex flex-wrap items-start gap-2">
        <span
          className={`min-w-0 flex-1 break-all text-sm text-foreground ${mono ? "font-mono text-xs" : ""}`}
        >
          {value}
        </span>
        {action}
      </dd>
    </div>
  );
}
