"use client";

/**
 * Contract simulation — driven only by real draft / deployment models.
 * Never shows hardcoded CommunityVault or other dummy walkthroughs.
 */

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { SimulationEmptyState } from "@/components/simulation/simulation-empty-state";
import { SimulationPlayer } from "@/components/simulation/simulation-player";
import { Skeleton } from "@/components/ui/skeleton";
import { loadDeployDraft } from "@/lib/client/deploy-draft";
import { fetchDeploymentById } from "@/lib/client/deployments-api";
import { getSupportedChain } from "@/lib/chains";
import type { SimulationModel } from "@/lib/simulation/types";
import { normalizeSimulationModel } from "@/lib/simulation/parse";

type LoadState =
  | { status: "loading" }
  | { status: "empty" }
  | { status: "missing"; contractName?: string }
  | { status: "not_found" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      model: SimulationModel;
      contractAddress?: string;
      networkName?: string;
      source: "draft" | "deployment";
    };

function SimulatePageInner() {
  const searchParams = useSearchParams();
  const deploymentId = searchParams.get("deploymentId")?.trim() || null;
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function load() {
      setState({ status: "loading" });

      if (deploymentId) {
        const result = await fetchDeploymentById(deploymentId, {
          signal: controller.signal,
        });
        if (cancelled) return;

        if (!result.success) {
          if (result.code === "NOT_FOUND") {
            setState({ status: "not_found" });
            return;
          }
          setState({
            status: "error",
            message: result.message,
          });
          return;
        }

        const model = normalizeSimulationModel(result.deployment.simulation);
        if (!model) {
          setState({
            status: "missing",
            contractName: result.deployment.contractName,
          });
          return;
        }

        const chain = getSupportedChain(result.deployment.chainId);
        setState({
          status: "ready",
          model,
          contractAddress: result.deployment.address,
          networkName: chain?.name ?? model.networkName,
          source: "deployment",
        });
        return;
      }

      const draft = loadDeployDraft();
      if (!draft) {
        setState({ status: "empty" });
        return;
      }

      const model = normalizeSimulationModel(draft.simulation);
      if (!model) {
        setState({
          status: "missing",
          contractName: draft.contractName,
        });
        return;
      }

      const chain = getSupportedChain(draft.chainId);
      setState({
        status: "ready",
        model,
        networkName: chain?.name ?? model.networkName,
        source: "draft",
      });
    }

    void load().catch((error) => {
      if (cancelled) return;
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Failed to load simulation.",
      });
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [deploymentId]);

  if (state.status === "loading") {
    return (
      <div className="mx-auto max-w-7xl space-y-8 px-6 py-11 md:px-11">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-6 w-full max-w-xl" />
        <Skeleton className="aspect-[16/11] w-full rounded-[2rem]" />
      </div>
    );
  }

  if (state.status === "empty") {
    return <SimulationEmptyState variant="empty" />;
  }
  if (state.status === "missing") {
    return (
      <SimulationEmptyState
        variant="missing"
        contractName={state.contractName}
      />
    );
  }
  if (state.status === "not_found") {
    return <SimulationEmptyState variant="not_found" />;
  }
  if (state.status === "error") {
    return (
      <SimulationEmptyState variant="error" message={state.message} />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-11 md:px-11">
      {state.source === "draft" ? (
        <p className="mb-6 text-sm text-muted-foreground">
          Preview from your current deploy draft.{" "}
          <Link
            href="/deploy"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Continue to deploy
          </Link>
        </p>
      ) : null}
      <SimulationPlayer
        model={state.model}
        contractAddress={state.contractAddress}
        networkName={state.networkName}
      />
    </div>
  );
}

export default function SimulatePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-8 px-6 py-11 md:px-11">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-6 w-full max-w-xl" />
          <Skeleton className="aspect-[16/11] w-full rounded-[2rem]" />
        </div>
      }
    >
      <SimulatePageInner />
    </Suspense>
  );
}
