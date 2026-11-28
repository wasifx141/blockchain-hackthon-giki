"use client";

/**
 * Minimal on-sheet deposit / withdraw tester.
 * Only renders when the ABI exposes vault-style entry points.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Wallet,
} from "lucide-react";
import {
  formatEther,
  parseEther,
  type Abi,
  type Address,
  type Hex,
} from "viem";
import {
  useAccount,
  useChainId,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { syncActivity } from "@/lib/client/activity-api";
import {
  detectContractTryCapabilities,
  hasContractTryActions,
} from "@/lib/client/contract-try";
import { getSupportedChain } from "@/lib/chains";
import type { DeploymentRecord } from "@/lib/deployments/types";
import { isArchivedStatus } from "@/lib/deployments/types";

type ContractTryPanelProps = {
  record: DeploymentRecord;
};

type PendingKind = "deposit" | "withdraw" | "refund" | null;

const QUICK_AMOUNTS = ["0.01", "0.05", "0.1"] as const;

export function ContractTryPanel({ record }: ContractTryPanelProps) {
  const caps = useMemo(
    () => detectContractTryCapabilities(record.abi as Abi),
    [record.abi],
  );

  const archived = isArchivedStatus(record.status);
  if (archived || !hasContractTryActions(caps)) {
    return null;
  }

  return <ContractTryPanelInner record={record} caps={caps} />;
}

function ContractTryPanelInner({
  record,
  caps,
}: {
  record: DeploymentRecord;
  caps: ReturnType<typeof detectContractTryCapabilities>;
}) {
  const chain = getSupportedChain(record.chainId);
  const symbol = chain?.nativeCurrency.symbol ?? "ETH";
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

  const [amount, setAmount] = useState("0.01");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingKind>(null);
  const [lastSuccess, setLastSuccess] = useState<Hex | null>(null);

  const onCorrectChain = isConnected && walletChainId === record.chainId;
  const contractAddress = record.address as Address;
  const abi = record.abi as Abi;

  const {
    data: vaultBalance,
    refetch: refetchBalance,
    isFetching: balanceLoading,
  } = useReadContract({
    address: contractAddress,
    abi,
    functionName: caps.balanceFn ?? "balances",
    args: address ? [address] : undefined,
    chainId: record.chainId,
    query: {
      enabled: Boolean(caps.balanceFn && address),
      retry: false,
    },
  });

  const {
    isLoading: isConfirming,
    isSuccess: writeConfirmed,
    error: receiptError,
  } = useWaitForTransactionReceipt({ hash: writeHash });

  useEffect(() => {
    if (!writeConfirmed || !pending || !writeHash) return;
    const kind = pending;
    setPending(null);
    setLastSuccess(writeHash);
    setError(null);
    resetWrite();
    void refetchBalance();
    void syncActivity({ deploymentId: record.id }).catch(() => {
      /* activity sync is best-effort */
    });
    // kind kept for potential future toast copy
    void kind;
  }, [
    writeConfirmed,
    pending,
    writeHash,
    resetWrite,
    refetchBalance,
    record.id,
  ]);

  useEffect(() => {
    if (writeError) {
      setError(shortError(writeError.message));
      setPending(null);
    }
  }, [writeError]);

  useEffect(() => {
    if (receiptError) {
      setError(shortError(receiptError.message));
      setPending(null);
    }
  }, [receiptError]);

  const busy = isWriting || isConfirming || pending !== null;

  const ensureReady = useCallback((): boolean => {
    setError(null);
    setLastSuccess(null);
    if (!isConnected || !address) {
      setError("Connect your wallet to try this contract.");
      return false;
    }
    if (!onCorrectChain) {
      setError(
        `Switch to ${chain?.name ?? `chain ${record.chainId}`} first.`,
      );
      return false;
    }
    return true;
  }, [
    isConnected,
    address,
    onCorrectChain,
    chain?.name,
    record.chainId,
  ]);

  const parseAmountWei = useCallback((): bigint | null => {
    const trimmed = amount.trim();
    if (!trimmed || Number(trimmed) <= 0) {
      setError(`Enter an amount greater than 0 ${symbol}.`);
      return null;
    }
    try {
      return parseEther(trimmed);
    } catch {
      setError("Amount looks invalid.");
      return null;
    }
  }, [amount, symbol]);

  const onDeposit = useCallback(() => {
    if (!caps.depositFn || !ensureReady() || !address) return;
    const value = parseAmountWei();
    if (value === null) return;
    setPending("deposit");
    writeContract({
      address: contractAddress,
      abi,
      functionName: caps.depositFn,
      value,
      chainId: record.chainId,
      account: address,
    });
  }, [
    caps.depositFn,
    ensureReady,
    address,
    parseAmountWei,
    writeContract,
    contractAddress,
    abi,
    record.chainId,
  ]);

  const onWithdraw = useCallback(() => {
    if (!caps.withdrawFn || !ensureReady() || !address) return;
    const value = parseAmountWei();
    if (value === null) return;
    setPending("withdraw");
    writeContract({
      address: contractAddress,
      abi,
      functionName: caps.withdrawFn,
      args: [value],
      chainId: record.chainId,
      account: address,
    });
  }, [
    caps.withdrawFn,
    ensureReady,
    address,
    parseAmountWei,
    writeContract,
    contractAddress,
    abi,
    record.chainId,
  ]);

  const onRefund = useCallback(() => {
    if (!caps.refundFn || !ensureReady() || !address) return;
    setPending("refund");
    writeContract({
      address: contractAddress,
      abi,
      functionName: caps.refundFn,
      chainId: record.chainId,
      account: address,
    });
  }, [
    caps.refundFn,
    ensureReady,
    address,
    writeContract,
    contractAddress,
    abi,
    record.chainId,
  ]);

  const balanceLabel =
    typeof vaultBalance === "bigint"
      ? `${formatEther(vaultBalance)} ${symbol}`
      : null;

  const explorerTx =
    lastSuccess && chain
      ? `${chain.explorer.url}/tx/${lastSuccess}`
      : null;

  const depositLabel = caps.depositFn
    ? caps.depositFn === "tip"
      ? "Tip"
      : caps.depositFn === "contribute"
        ? "Contribute"
        : "Deposit"
    : null;

  return (
    <section className="overflow-hidden rounded-2xl border border-border/60 bg-background/40">
      <div className="flex items-start justify-between gap-3 border-b border-border/50 px-4 py-3.5">
        <div>
          <p className="text-sm font-medium text-foreground">Try the contract</p>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
            Send a little {symbol} in, then pull it back — same wallet pays gas.
          </p>
        </div>
        {caps.balanceFn ? (
          <div className="shrink-0 rounded-xl border border-border/50 bg-card/80 px-2.5 py-1.5 text-right">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Your balance
            </p>
            <p className="mt-0.5 font-mono text-xs text-foreground">
              {balanceLoading && !balanceLabel
                ? "…"
                : (balanceLabel ?? `0 ${symbol}`)}
            </p>
          </div>
        ) : null}
      </div>

      <div className="space-y-3 px-4 py-3.5">
        {!isConnected ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Wallet className="size-3.5" />
            Connect a wallet to deposit or withdraw.
          </p>
        ) : null}

        {isConnected && !onCorrectChain ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-950 dark:text-amber-100">
            <span>Wrong network for this contract.</span>
            <button
              type="button"
              disabled={isSwitching}
              onClick={() => switchChain?.({ chainId: record.chainId })}
              className="font-medium underline underline-offset-2"
            >
              {isSwitching
                ? "Switching…"
                : `Switch to ${chain?.name ?? record.chainId}`}
            </button>
          </div>
        ) : null}

        <div className="space-y-2">
          <label
            htmlFor={`try-amount-${record.id}`}
            className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
          >
            Amount
          </label>
          <div className="relative">
            <Input
              id={`try-amount-${record.id}`}
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError(null);
              }}
              disabled={busy}
              placeholder="0.01"
              className="h-10 rounded-xl border-border/60 bg-card/50 pr-14 font-mono text-sm"
            />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-muted-foreground">
              {symbol}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_AMOUNTS.map((value) => (
              <button
                key={value}
                type="button"
                disabled={busy}
                onClick={() => {
                  setAmount(value);
                  setError(null);
                }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  amount === value
                    ? "border-primary/40 bg-primary/10 text-foreground"
                    : "border-border/60 bg-card/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {caps.depositFn && depositLabel ? (
            <Button
              size="sm"
              disabled={busy || !isConnected}
              onClick={onDeposit}
              className="shadow-button"
            >
              {pending === "deposit" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ArrowDownToLine className="size-3.5" />
              )}
              {pending === "deposit"
                ? isConfirming
                  ? "Confirming…"
                  : "Depositing…"
                : depositLabel}
            </Button>
          ) : null}

          {caps.withdrawFn ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !isConnected}
              onClick={onWithdraw}
            >
              {pending === "withdraw" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ArrowUpFromLine className="size-3.5" />
              )}
              {pending === "withdraw"
                ? isConfirming
                  ? "Confirming…"
                  : "Withdrawing…"
                : "Withdraw"}
            </Button>
          ) : null}

          {caps.refundFn ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || !isConnected}
              onClick={onRefund}
              className="text-muted-foreground hover:text-foreground"
            >
              {pending === "refund" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : null}
              {pending === "refund" ? "Refunding…" : "Refund all"}
            </Button>
          ) : null}
        </div>

        {error ? (
          <p
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs leading-5 text-destructive"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        {lastSuccess && !error ? (
          <p className="flex flex-wrap items-center gap-2 text-xs text-success">
            <CheckCircle2 className="size-3.5 shrink-0" />
            <span>Transaction confirmed.</span>
            {explorerTx ? (
              <a
                href={explorerTx}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-2 hover:underline"
              >
                View tx <ExternalLink className="size-3" />
              </a>
            ) : null}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function shortError(message: string): string {
  const trimmed = message.trim();
  if (trimmed.length <= 180) return trimmed;
  return `${trimmed.slice(0, 177)}…`;
}
