"use client";

/**
 * Shared archive / delete confirmation panels for deployment actions.
 */
import { formatEther } from "viem";

type BalanceSnap =
  | {
      value: bigint;
      symbol: string;
    }
  | undefined;

type ArchiveDialogProps = {
  balanceLoading: boolean;
  contractBalance: BalanceSnap;
  archiveAck: boolean;
  onArchiveAckChange: (value: boolean) => void;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function DeploymentArchiveDialog({
  balanceLoading,
  contractBalance,
  archiveAck,
  onArchiveAckChange,
  busy,
  onConfirm,
  onCancel,
}: ArchiveDialogProps) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
      <p className="font-medium">Archive this deployment?</p>
      <p className="leading-6">
        Archiving only hides it in ChainPilot. The contract remains on-chain
        forever and can still hold funds.
      </p>
      <BalanceNote
        balanceLoading={balanceLoading}
        contractBalance={contractBalance}
      />
      <label className="flex items-start gap-2 text-xs leading-5">
        <input
          type="checkbox"
          checked={archiveAck}
          onChange={(e) => onArchiveAckChange(e.target.checked)}
          className="mt-0.5 h-4 w-4"
        />
        <span>
          I understand archive only hides this row in ChainPilot and does not
          delete the on-chain contract.
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!archiveAck || busy}
          onClick={onConfirm}
          className="inline-flex h-9 items-center justify-center rounded-xl bg-amber-800 px-3 text-xs font-medium text-white disabled:opacity-50"
        >
          {busy ? "Archiving…" : "Confirm archive"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="inline-flex h-9 items-center justify-center rounded-xl border border-border px-3 text-xs font-medium"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

type DeleteDialogProps = {
  balanceLoading: boolean;
  contractBalance: BalanceSnap;
  deleteAck: boolean;
  onDeleteAckChange: (value: boolean) => void;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function DeploymentDeleteDialog({
  balanceLoading,
  contractBalance,
  deleteAck,
  onDeleteAckChange,
  busy,
  onConfirm,
  onCancel,
}: DeleteDialogProps) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
      <p className="font-medium text-foreground">
        Remove from ChainPilot registry?
      </p>
      <p className="leading-6 text-muted-foreground">
        This deletes the deployment record from ChainPilot history. The on-chain
        contract is unchanged and cannot be destroyed from here.
      </p>
      <BalanceNote
        balanceLoading={balanceLoading}
        contractBalance={contractBalance}
      />
      <label className="flex items-start gap-2 text-xs leading-5 text-foreground">
        <input
          type="checkbox"
          checked={deleteAck}
          onChange={(e) => onDeleteAckChange(e.target.checked)}
          className="mt-0.5 h-4 w-4"
        />
        <span>
          I understand this only removes the ChainPilot registry row, not the
          on-chain contract.
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!deleteAck || busy}
          onClick={onConfirm}
          className="inline-flex h-9 items-center justify-center rounded-xl bg-destructive px-3 text-xs font-medium text-white disabled:opacity-50"
        >
          {busy ? "Removing…" : "Confirm delete"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="inline-flex h-9 items-center justify-center rounded-xl border border-border px-3 text-xs font-medium text-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function BalanceNote({
  balanceLoading,
  contractBalance,
}: {
  balanceLoading: boolean;
  contractBalance: BalanceSnap;
}) {
  if (balanceLoading) {
    return <p className="text-xs opacity-80">Checking contract balance…</p>;
  }
  if (contractBalance && contractBalance.value > BigInt(0)) {
    return (
      <p className="rounded-lg bg-background/40 px-2 py-2 text-xs leading-5 text-foreground">
        This contract holds{" "}
        <span className="font-mono">
          {formatEther(contractBalance.value)} {contractBalance.symbol}
        </span>
        . Withdraw funds first if you still need them — this action will not
        move or burn the balance.
      </p>
    );
  }
  return (
    <p className="text-xs opacity-80">
      Native balance looks empty (or could not be read yet).
    </p>
  );
}
