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
      <div className="rounded-lg border border-zinc-200 bg-white px-4 py-4 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
        <p>
          Connect the wallet that owns your deployments to see them here
          {status === "connecting" ? " (connecting…)" : "."}
        </p>
        <p className="mt-2 text-xs text-zinc-500">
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
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Showing contracts owned by{" "}
          <span className="break-all font-mono text-xs text-zinc-800 dark:text-zinc-200">
            {address}
          </span>
        </p>
        <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-4 w-4"
          />
          Show archived
          {archivedCount > 0 ? (
            <span className="text-xs text-zinc-500">({archivedCount})</span>
          ) : null}
        </label>
      </div>

      {loading ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400" role="status">
          Loading deployments…
        </p>
      ) : null}

      {error ? (
        <div
          className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200"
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
        <div className="rounded-lg border border-dashed border-zinc-300 px-4 py-6 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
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
