"use client";

/**
 * One-click explorer source verification control.
 * Used on deploy success + deployment detail.
 */
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, ExternalLink, Loader2, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { postVerifyDeployment } from "@/lib/client/verify-api";
import { getSupportedChain } from "@/lib/chains";
import type { DeploymentRecord } from "@/lib/deployments/types";

type VerifyOnExplorerButtonProps = {
  record: DeploymentRecord;
  /** Called with the updated deployment after a verify attempt. */
  onUpdated?: (record: DeploymentRecord) => void;
  /** `button` matches success-card link styling; `outline` matches detail sheet. */
  variant?: "button" | "outline";
  size?: "default" | "sm";
  className?: string;
};

function addressExplorerUrl(record: DeploymentRecord): string | null {
  const chain = getSupportedChain(record.chainId);
  return chain ? `${chain.explorer.url}/address/${record.address}` : null;
}

export function VerifyOnExplorerButton({
  record,
  onUpdated,
  variant = "outline",
  size = "sm",
  className,
}: VerifyOnExplorerButtonProps) {
  const [local, setLocal] = useState(record);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    record.verificationError ?? null,
  );
  const [explorerUrl, setExplorerUrl] = useState<string | null>(() =>
    addressExplorerUrl(record),
  );

  useEffect(() => {
    setLocal(record);
    setError(record.verificationError ?? null);
    setExplorerUrl(addressExplorerUrl(record));
  }, [record]);

  const chain = getSupportedChain(local.chainId);
  const explorerName = chain?.explorer.name ?? "Explorer";
  const verified =
    local.verified || local.verificationStatus === "verified";
  const canVerify = Boolean(local.source?.trim());

  const runVerify = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await postVerifyDeployment(local.id);
    setBusy(false);

    if (result.success) {
      setLocal(result.deployment);
      if (result.explorerUrl) setExplorerUrl(result.explorerUrl);
      setError(null);
      onUpdated?.(result.deployment);
      return;
    }

    if (result.deployment) {
      setLocal(result.deployment);
      onUpdated?.(result.deployment);
    }
    if (result.explorerUrl) setExplorerUrl(result.explorerUrl);
    setError(result.message);
  }, [busy, local.id, onUpdated]);

  if (verified) {
    return (
      <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-success/35 bg-success/10 px-3 text-xs font-medium text-success">
            <BadgeCheck className="size-3.5" />
            Source verified
          </span>
          {explorerUrl ? (
            <a
              href={explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
            >
              <ExternalLink className="size-3.5" />
              View on {explorerName}
            </a>
          ) : null}
        </div>
      </div>
    );
  }

  const buttonClass =
    "inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted disabled:pointer-events-none disabled:opacity-50";

  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      {variant === "button" ? (
        <button
          type="button"
          disabled={busy || !canVerify}
          onClick={() => void runVerify()}
          className={buttonClass}
          title={
            canVerify
              ? undefined
              : "Source code was not stored with this deployment."
          }
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="size-3.5" />
          )}
          {busy ? "Verifying…" : error ? "Retry verify" : "Verify on Explorer"}
        </button>
      ) : (
        <Button
          size={size}
          variant="outline"
          disabled={busy || !canVerify}
          onClick={() => void runVerify()}
          title={
            canVerify
              ? undefined
              : "Source code was not stored with this deployment."
          }
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="size-3.5" />
          )}
          {busy ? "Verifying…" : error ? "Retry verify" : "Verify on Explorer"}
        </Button>
      )}

      {busy ? (
        <p className="text-xs text-muted-foreground">
          Submitting source to {explorerName}…
        </p>
      ) : null}

      {!canVerify && !busy ? (
        <p className="text-xs text-muted-foreground">
          No stored source — redeploy with AvaCore to enable one-click verify.
        </p>
      ) : null}

      {error && !busy ? (
        <p
          className="max-w-md text-xs leading-5 text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
