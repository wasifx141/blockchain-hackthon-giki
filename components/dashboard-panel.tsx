"use client";

/**
 * /dashboard body: deployments owned by the connected wallet (Neon via API).
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";

import { DashboardDeploymentCard } from "@/components/dashboard-deployment-card";
import { fetchDeployments } from "@/lib/client/deployments-api";
import type { DeploymentRecord } from "@/lib/deployments/types";
import { isArchivedStatus } from "@/lib/deployments/types";

export function DashboardPanel() {
  const { address, isConnected, status } = useAccount();
  const [showArchived, setShowArchived] = useState(false);
  const [deployments, setDeployments] = useState<DeploymentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const refresh = useCallback(() => {
    setRevision((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!address) {
      setDeployments([]);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        // Always include archived so we can show the archived count + filter.
        const result = await fetchDeployments(
          { walletAddress: address, includeArchived: true },
          { signal: controller.signal },
        );

        if (controller.signal.aborted) {
          return;
        }

        if (!result.success) {
          setDeployments([]);
          setError(result.message);
          setLoading(false);
          return;
        }

        setDeployments(result.deployments);
        setError(null);
        setLoading(false);
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setDeployments([]);
        setError(
          error instanceof Error ? error.message : "Failed to load deployments.",
        );
        setLoading(false);
      }
    })();

    return () => {
      controller.abort();
    };
  }, [address, revision]);

  const archivedCount = useMemo(
    () => deployments.filter((d) => isArchivedStatus(d.status)).length,
    [deployments],
  );

  const visible = useMemo(() => {
    if (showArchived) {
      return deployments;
    }
    return deployments.filter((d) => !isArchivedStatus(d.status));
  }, [deployments, showArchived]);

  if (!isConnected || !address) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/40 px-4 py-4 text-sm text-muted-foreground">
        <p>
          Connect the wallet that owns your deployments to see them here
          {status === "connecting" ? " (connecting…)" : "."}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          New deploys from{" "}
          <Link href="/deploy" className="underline underline-offset-2">
            /deploy
          </Link>{" "}
          appear after verified success (saved to Neon).
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Showing contracts owned by{" "}
          <span className="break-all font-mono text-xs text-foreground">
            {address}
          </span>
        </p>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          Show archived
          {archivedCount > 0 ? (
            <span className="text-xs text-muted-foreground">
              ({archivedCount})
            </span>
          ) : null}
        </label>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground" role="status">
          Loading deployments…
        </p>
      ) : null}

      {error ? (
        <div
          className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          role="alert"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={refresh}
            className="mt-2 text-xs font-medium underline underline-offset-2"
          >
            Retry
          </button>
        </div>
      ) : null}

      {!loading && !error && visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
          {showArchived ? (
            <p>No deployments (including archived) for this wallet yet.</p>
          ) : archivedCount > 0 ? (
            <p>
              No active deployments. Turn on <em>Show archived</em> to see{" "}
              {archivedCount} hidden{" "}
              {archivedCount === 1 ? "contract" : "contracts"}.
            </p>
          ) : (
            <p>
              No deployments yet. Generate on{" "}
              <Link href="/chat" className="underline underline-offset-2">
                /chat
              </Link>{" "}
              and deploy on{" "}
              <Link href="/deploy" className="underline underline-offset-2">
                /deploy
              </Link>
              .
            </p>
          )}
        </div>
      ) : null}

      {!loading && !error && visible.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {visible.map((record) => (
            <li key={record.id}>
              <DashboardDeploymentCard
                record={record}
                walletAddress={address}
                onChanged={refresh}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
