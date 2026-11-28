/**
 * Wallet-scoped deployments list (Neon via GET /api/deployments).
 * Shared by dashboard overview stats and the deployments panel.
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount } from "wagmi";

import { fetchDeployments } from "@/lib/client/deployments-api";
import type { DeploymentRecord } from "@/lib/deployments/types";

export type UseWalletDeploymentsResult = {
  address: `0x${string}` | undefined;
  isConnected: boolean;
  status: ReturnType<typeof useAccount>["status"];
  records: DeploymentRecord[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

export function useWalletDeployments(): UseWalletDeploymentsResult {
  const { address, isConnected, status } = useAccount();
  const [records, setRecords] = useState<DeploymentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const refresh = useCallback(() => {
    setRevision((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!address) {
      setRecords([]);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const result = await fetchDeployments(
          { walletAddress: address, includeArchived: true },
          { signal: controller.signal },
        );

        if (controller.signal.aborted) {
          return;
        }

        if (!result.success) {
          setRecords([]);
          setError(result.message);
          setLoading(false);
          return;
        }

        setRecords(result.deployments);
        setError(null);
        setLoading(false);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setRecords([]);
        setError(
          err instanceof Error ? err.message : "Failed to load deployments.",
        );
        setLoading(false);
      }
    })();

    return () => {
      controller.abort();
    };
  }, [address, revision]);

  return {
    address,
    isConnected,
    status,
    records,
    loading,
    error,
    refresh,
  };
}
