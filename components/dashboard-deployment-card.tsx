"use client";

/**
 * One deployment row on /dashboard: status, pause/unpause, pack, archive.
 * Pause/archive mutations persist via PATCH /api/deployments/[id].
 */
import { useEffect, useMemo, useState } from "react";
import {
  formatEther,
  getAddress,
  isAddressEqual,
  type Abi,
  type Address,
  type Hex,
} from "viem";
import {
  useAccount,
  useBalance,
  useChainId,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";

import { DeployToOtherChain } from "@/components/deploy-to-other-chain";
import { IntegrationPackPanel } from "@/components/integration-pack-panel";
import { patchDeploymentApi } from "@/lib/client/deployments-api";
import { formatRelativeTime } from "@/lib/client/format-relative-time";
import { useCopiedState } from "@/lib/client/use-copied-state";
import { getSupportedChain } from "@/lib/chains";
import {
  isArchivedStatus,
  type DeploymentRecord,
} from "@/lib/deployments/types";

type DashboardDeploymentCardProps = {
  record: DeploymentRecord;
  walletAddress: string;
  onChanged: () => void;
};

type StatusKind = "active" | "paused" | "archived" | "unknown";

export function DashboardDeploymentCard({
  record,
  walletAddress,
  onChanged,
}: DashboardDeploymentCardProps) {
  const { address, isConnected } = useAccount();
  const walletChainId = useChainId();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const {
    writeContract,
    data: writeHash,
    error: writeError,
    isPending: isWriting,
    reset: resetWrite,
  } = useWriteContract();

  const [showPack, setShowPack] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [archiveAck, setArchiveAck] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<"pause" | "unpause" | null>(
    null,
  );
  const [patchBusy, setPatchBusy] = useState(false);
  const { copy, isCopied } = useCopiedState();

  const chain = getSupportedChain(record.chainId);
  const archived = isArchivedStatus(record.status);
  const contractAddress = record.address as Address;
  const abi = record.abi as Abi;
  const onCorrectChain = isConnected && walletChainId === record.chainId;

  const {
    data: onChainOwner,
    isFetching: ownerLoading,
    error: ownerError,
  } = useReadContract({
    address: contractAddress,
    abi,
    functionName: "owner",
    chainId: record.chainId,
    query: { enabled: !archived, retry: false },
  });

  const {
    data: paused,
    isFetching: pausedLoading,
    refetch: refetchPaused,
  } = useReadContract({
    address: contractAddress,
    abi,
    functionName: "paused",
    chainId: record.chainId,
    query: { enabled: !archived, retry: false },
  });

  const { data: contractBalance, isLoading: balanceLoading } = useBalance({
    address: contractAddress,
    chainId: record.chainId,
    query: { enabled: showArchive },
  });

  const {
    isLoading: isConfirming,
    isSuccess: writeConfirmed,
    error: receiptError,
  } = useWaitForTransactionReceipt({
    hash: writeHash,
  });

  const isOwner = useMemo(() => {
    if (!address || !onChainOwner || typeof onChainOwner !== "string") {
      return false;
    }
    try {
      return isAddressEqual(getAddress(address), getAddress(onChainOwner));
    } catch {
      return false;
    }
  }, [address, onChainOwner]);

  // Live on-chain pause when available; DB status for archived / fallback.
  const status: StatusKind = archived
    ? "archived"
    : paused === true
      ? "paused"
      : paused === false
        ? "active"
        : record.status === "paused"
          ? "paused"
          : record.status === "active"
            ? "active"
            : "unknown";

  const explorerUrl = chain
    ? `${chain.explorer.url}/address/${record.address}`
    : null;

  useEffect(() => {
    if (!writeConfirmed || !pendingAction) {
      return;
    }

    const action = pendingAction;
    let cancelled = false;

    void (async () => {
      setPatchBusy(true);
      const result = await patchDeploymentApi(record.id, {
        action: "setStatus",
        status: action === "pause" ? "paused" : "active",
        walletAddress,
      });

      if (cancelled) {
        return;
      }

      setPatchBusy(false);
      setPendingAction(null);
      resetWrite();
      void refetchPaused();

      if (!result.success) {
        setActionError(
          `On-chain ${action} succeeded, but saving status failed: ${result.message}`,
        );
        return;
      }

      onChanged();
    })();

    return () => {
      cancelled = true;
    };
  }, [
    writeConfirmed,
    pendingAction,
    record.id,
    walletAddress,
    resetWrite,
    refetchPaused,
    onChanged,
  ]);

  useEffect(() => {
    if (writeError) {
      setActionError(writeError.message);
      setPendingAction(null);
    }
  }, [writeError]);

  useEffect(() => {
    if (receiptError) {
      setActionError(receiptError.message);
      setPendingAction(null);
    }
  }, [receiptError]);

  async function handleCopyAddress() {
    const ok = await copy("address", record.address);
    if (!ok) {
      setActionError("Could not copy address to the clipboard.");
    }
  }

  function handlePauseToggle() {
    setActionError(null);
    if (!isConnected || !address) {
      setActionError("Connect your wallet to pause or unpause.");
      return;
    }
    if (!onCorrectChain) {
      setActionError(
        `Switch to ${chain?.name ?? `chain ${record.chainId}`} first.`,
      );
      return;
    }
    if (!isOwner) {
      setActionError("Only the on-chain owner can pause or unpause.");
      return;
    }

    const nextAction = paused === true ? "unpause" : "pause";
    setPendingAction(nextAction);
    writeContract({
      address: contractAddress,
      abi,
      functionName: nextAction,
      chainId: record.chainId,
      account: address,
    });
  }

  async function handleArchiveConfirm() {
    if (!archiveAck) {
      return;
    }
    setActionError(null);
    setPatchBusy(true);
    const result = await patchDeploymentApi(record.id, {
      action: "archive",
      walletAddress,
    });
    setPatchBusy(false);

    if (!result.success) {
      setActionError(result.message);
      return;
    }

    setShowArchive(false);
    setArchiveAck(false);
    onChanged();
  }

  async function handleUnarchive() {
    setActionError(null);
    setPatchBusy(true);
    const result = await patchDeploymentApi(record.id, {
      action: "unarchive",
      walletAddress,
    });
    setPatchBusy(false);

    if (!result.success) {
      setActionError(result.message);
      return;
    }

    onChanged();
  }

  const busy = isWriting || isConfirming || patchBusy;
  const canControl =
    isConnected && onCorrectChain && isOwner && !archived && !busy;

  return (
    <article className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {record.contractName}
            </h3>
            <StatusBadge status={status} />
          </div>
          {record.summary ? (
            <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              {record.summary}
            </p>
          ) : null}
        </div>
        <p className="shrink-0 text-xs text-zinc-500">
          {formatRelativeTime(record.timestamp)}
        </p>
      </div>

      <dl className="grid gap-2 text-sm">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
          <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Address
          </dt>
          <dd className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="break-all font-mono text-xs text-zinc-800 dark:text-zinc-200">
              {record.address}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyAddress()}
              className="text-xs font-medium text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-300"
            >
              {isCopied("address") ? "Copied" : "Copy"}
            </button>
            {explorerUrl ? (
              <a
                href={explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-300"
              >
                Explorer
              </a>
            ) : null}
          </dd>
        </div>
        <div>
          <dt className="inline text-xs font-medium uppercase tracking-wide text-zinc-500">
            Chain{" "}
          </dt>
          <dd className="inline text-zinc-800 dark:text-zinc-200">
            {chain?.name ?? `Chain ${record.chainId}`}{" "}
            <span className="font-mono text-xs text-zinc-500">
              ({record.chainId})
            </span>
          </dd>
        </div>
        {record.originalDeploymentId ? (
          <div>
            <dt className="inline text-xs font-medium uppercase tracking-wide text-zinc-500">
              Converted from{" "}
            </dt>
            <dd className="inline break-all font-mono text-xs text-zinc-600 dark:text-zinc-400">
              {record.originalDeploymentId}
            </dd>
          </div>
        ) : null}
      </dl>

      {!archived && ownerLoading ? (
        <p className="text-xs text-zinc-500">Checking owner…</p>
      ) : null}
      {!archived && ownerError ? (
        <p className="text-xs text-amber-800 dark:text-amber-200">
          Could not read owner() on this chain — pause controls stay locked.
        </p>
      ) : null}
      {!archived && isConnected && onChainOwner && !isOwner ? (
        <p className="text-xs text-amber-800 dark:text-amber-200">
          Connected wallet is not the on-chain owner. Pause/unpause disabled.
        </p>
      ) : null}
      {!archived && isConnected && !onCorrectChain ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-amber-800 dark:text-amber-200">
            Wallet is on chain {walletChainId}; this deploy targets{" "}
            {chain?.name ?? record.chainId}.
          </p>
          {chain ? (
            <button
              type="button"
              disabled={isSwitching || !switchChain}
              onClick={() => switchChain?.({ chainId: record.chainId })}
              className="text-xs font-medium underline underline-offset-2"
            >
              {isSwitching ? "Switching…" : `Switch to ${chain.name}`}
            </button>
          ) : null}
        </div>
      ) : null}

      {actionError ? (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {actionError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {!archived ? (
          <button
            type="button"
            onClick={handlePauseToggle}
            disabled={!canControl || pausedLoading || paused === undefined}
            className="inline-flex h-9 items-center justify-center rounded-md bg-zinc-900 px-3 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {busy && pendingAction
              ? pendingAction === "pause"
                ? "Pausing…"
                : "Unpausing…"
              : paused === true
                ? "Unpause"
                : "Pause"}
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => setShowPack((v) => !v)}
          className="inline-flex h-9 items-center justify-center rounded-md border border-zinc-300 px-3 text-xs font-medium text-zinc-800 dark:border-zinc-600 dark:text-zinc-100"
        >
          {showPack ? "Hide integration pack" : "View integration pack"}
        </button>

        {archived ? (
          <button
            type="button"
            disabled={patchBusy}
            onClick={() => void handleUnarchive()}
            className="inline-flex h-9 items-center justify-center rounded-md border border-zinc-300 px-3 text-xs font-medium text-zinc-800 disabled:opacity-50 dark:border-zinc-600 dark:text-zinc-100"
          >
            {patchBusy ? "Unarchiving…" : "Unarchive"}
          </button>
        ) : (
          <button
            type="button"
            disabled={patchBusy}
            onClick={() => {
              setShowArchive(true);
              setArchiveAck(false);
              setActionError(null);
            }}
            className="inline-flex h-9 items-center justify-center rounded-md border border-amber-500/50 px-3 text-xs font-medium text-amber-900 dark:text-amber-100"
          >
            Archive
          </button>
        )}
      </div>

      {!archived ? <DeployToOtherChain record={record} /> : null}

      {writeHash ? (
        <p className="break-all font-mono text-[11px] text-zinc-500">
          Tx {(writeHash as Hex).slice(0, 18)}…
        </p>
      ) : null}

      {showPack ? (
        <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-3 dark:border-zinc-700 dark:bg-zinc-950">
          <IntegrationPackPanel record={record} compact />
        </div>
      ) : null}

      {showArchive ? (
        <div className="flex flex-col gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-3 text-sm text-amber-950 dark:text-amber-100">
          <p className="font-medium">Archive this deployment?</p>
          <p className="leading-6">
            Archiving only hides it on the dashboard. The contract remains
            on-chain forever and can still hold funds.
          </p>
          {balanceLoading ? (
            <p className="text-xs">Checking contract balance…</p>
          ) : contractBalance && contractBalance.value > BigInt(0) ? (
            <p className="rounded-md bg-amber-500/20 px-2 py-2 text-xs leading-5">
              This contract holds{" "}
              <span className="font-mono">
                {formatEther(contractBalance.value)}{" "}
                {contractBalance.symbol}
              </span>
              . Withdraw funds first if you still need them — archive will not
              move or burn the balance.
            </p>
          ) : (
            <p className="text-xs opacity-80">
              Native balance looks empty (or could not be read yet).
            </p>
          )}
          <label className="flex items-start gap-2 text-xs leading-5">
            <input
              type="checkbox"
              checked={archiveAck}
              onChange={(e) => setArchiveAck(e.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              I understand archive only hides this row in ChainPilot and does
              not delete the on-chain contract.
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!archiveAck || patchBusy}
              onClick={() => void handleArchiveConfirm()}
              className="inline-flex h-9 items-center justify-center rounded-md bg-amber-800 px-3 text-xs font-medium text-white disabled:opacity-50"
            >
              {patchBusy ? "Archiving…" : "Confirm archive"}
            </button>
            <button
              type="button"
              disabled={patchBusy}
              onClick={() => {
                setShowArchive(false);
                setArchiveAck(false);
              }}
              className="inline-flex h-9 items-center justify-center rounded-md border border-zinc-400/50 px-3 text-xs font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

function StatusBadge({ status }: { status: StatusKind }) {
  const styles: Record<StatusKind, string> = {
    active:
      "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-500/30",
    paused:
      "bg-amber-500/15 text-amber-900 dark:text-amber-100 border-amber-500/40",
    archived:
      "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-400/40",
    unknown:
      "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-400/30",
  };
  const labels: Record<StatusKind, string> = {
    active: "Active",
    paused: "Paused",
    archived: "Archived",
    unknown: "Status…",
  };

  return (
    <span
      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}
