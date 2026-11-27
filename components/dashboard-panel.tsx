"use client";

/**
 * /dashboard body: deployments owned by the connected wallet.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";

import { DashboardDeploymentCard } from "@/components/dashboard-deployment-card";
import {
  listDeployments,
  type DeploymentRecord,
} from "@/lib/client/deployment-history";

export function DashboardPanel() {
  const { address, isConnected, status } = useAccount();
  const [showArchived, setShowArchived] = useState(false);
  const [revision, setRevision] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const refresh = useCallback(() => {
    setRevision((n) => n + 1);
  }, []);

  const deployments = useMemo(() => {
    void revision;
    if (!hydrated || !address) {
      return [] as DeploymentRecord[];
    }
    return listDeployments({
      owner: address,
      includeArchived: showArchived,
    });
  }, [address, showArchived, revision, hydrated]);

  const archivedCount = useMemo(() => {
    void revision;
    if (!hydrated || !address) {
      return 0;
    }
    return listDeployments({
      owner: address,
      archivedOnly: true,
    }).length;
  }, [address, revision, hydrated]);

  if (!hydrated) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
    );
  }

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
          appear after verified success.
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

      {deployments.length === 0 ? (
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
      ) : (
        <ul className="flex flex-col gap-4">
          {deployments.map((record) => (
            <li key={`${record.chainId}-${record.address.toLowerCase()}`}>
              <DashboardDeploymentCard
                record={record}
                onChanged={refresh}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
