"use client";

/**
 * On-chain activity timeline — indexed contract events for the signed-in user.
 */

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, History, RefreshCw, Rocket } from "lucide-react";
import { toast } from "sonner";

import { activityIcon } from "@/components/app/activity-icon";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ActivityEventKind, ActivityFeedItem } from "@/lib/activity/types";
import { ACTIVITY_EVENT_KINDS } from "@/lib/activity/types";
import { getSupportedChain } from "@/lib/chains";
import {
  fetchActivity,
  syncActivity,
} from "@/lib/client/activity-api";
import { fetchDeployments } from "@/lib/client/deployments-api";
import type { DeploymentRecord } from "@/lib/deployments/types";
import { formatDate, formatDateTime, shortAddress } from "@/lib/format";
import { cn } from "@/lib/utils";

type KindFilter = "all" | ActivityEventKind;

const KIND_FILTERS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All events" },
  { id: "deposit", label: "Deposits" },
  { id: "withdraw", label: "Withdrawals" },
  { id: "pause", label: "Pauses" },
  { id: "unpause", label: "Unpauses" },
  { id: "ownership", label: "Ownership" },
  { id: "transfer", label: "Transfers" },
  { id: "other", label: "Other" },
];

function parseKind(raw: string | null): KindFilter {
  if (raw && (ACTIVITY_EVENT_KINDS as readonly string[]).includes(raw)) {
    return raw as ActivityEventKind;
  }
  return "all";
}

function chainShort(chainId: number): string {
  const chain = getSupportedChain(chainId);
  if (!chain) return String(chainId);
  return chain.nativeCurrency.symbol;
}

function timeLabel(ms: number): string {
  const full = formatDateTime(ms);
  const parts = full.split(", ");
  return parts.length > 1 ? parts[parts.length - 1]! : full;
}

function ActivityFeedInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const kind = parseKind(searchParams.get("kind"));
  const deploymentId = searchParams.get("deploymentId")?.trim() || "";

  const [items, setItems] = useState<ActivityFeedItem[]>([]);
  const [deployments, setDeployments] = useState<DeploymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const setSearch = useCallback(
    (
      patch: { kind?: KindFilter; deploymentId?: string },
      replace = false,
    ) => {
      const next = new URLSearchParams(searchParams.toString());
      if (patch.kind !== undefined) {
        if (patch.kind === "all") next.delete("kind");
        else next.set("kind", patch.kind);
      }
      if (patch.deploymentId !== undefined) {
        if (!patch.deploymentId || patch.deploymentId === "all") {
          next.delete("deploymentId");
        } else {
          next.set("deploymentId", patch.deploymentId);
        }
      }
      const qs = next.toString();
      router[replace ? "replace" : "push"](
        qs ? `/activity?${qs}` : "/activity",
      );
    },
    [router, searchParams],
  );

  const reload = useCallback(() => {
    setReloadToken((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setLoadError(null);

      const [activityResult, deploymentsResult] = await Promise.all([
        fetchActivity(
          {
            ...(deploymentId ? { deploymentId } : {}),
            limit: 200,
          },
          { signal: controller.signal },
        ),
        fetchDeployments(
          { includeArchived: true },
          { signal: controller.signal },
        ),
      ]);

      if (cancelled) return;

      if (activityResult.success) {
        setItems(activityResult.activity);
      } else {
        setItems([]);
        setLoadError(activityResult.message);
      }

      if (deploymentsResult.success) {
        setDeployments(deploymentsResult.deployments);
      }

      setLoading(false);
    }

    void load().catch(() => {
      if (!cancelled) {
        setItems([]);
        setLoadError("Could not load activity.");
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [deploymentId, reloadToken]);

  const visible = useMemo(
    () => items.filter((item) => kind === "all" || item.kind === kind),
    [items, kind],
  );

  const groups = useMemo(() => {
    const map = new Map<string, ActivityFeedItem[]>();
    for (const item of visible) {
      const key = formatDate(item.timestamp);
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return [...map.entries()];
  }, [visible]);

  async function handleRefresh() {
    setSyncing(true);
    try {
      const result = await syncActivity(
        deploymentId ? { deploymentId } : undefined,
      );
      if (!result.success) {
        toast.error("Could not refresh activity", {
          description: result.message,
        });
        return;
      }
      const errorCount = result.results.reduce(
        (n, row) => n + row.errors.length,
        0,
      );
      if (result.indexed > 0) {
        toast.success(
          `Indexed ${result.indexed} new event${result.indexed === 1 ? "" : "s"}`,
        );
      } else if (errorCount > 0) {
        toast.message("Refresh finished with warnings", {
          description: "Some RPC lookups failed — stored events still show.",
        });
      } else {
        toast.message("Already up to date");
      }
      reload();
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-11">
      <PageHeader
        eyebrow="Ledger"
        title="Activity"
        description="On-chain events from your deployed contracts, in order."
        actions={
          <Button
            variant="outline"
            onClick={() => void handleRefresh()}
            disabled={syncing || loading}
          >
            <RefreshCw className={cn("size-4", syncing && "animate-spin")} />
            {syncing ? "Refreshing…" : "Refresh"}
          </Button>
        }
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-3">
          {KIND_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setSearch({ kind: filter.id })}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm transition-colors",
                kind === filter.id
                  ? "border-primary bg-primary-soft font-medium text-primary"
                  : "glass text-muted-foreground hover:text-foreground",
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <Select
          value={deploymentId || "all"}
          onValueChange={(value) =>
            setSearch({ deploymentId: value === "all" ? "" : value })
          }
        >
          <SelectTrigger className="glass w-full rounded-2xl border sm:w-[240px]">
            <SelectValue placeholder="All contracts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All contracts</SelectItem>
            {deployments.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.contractName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : loadError ? (
        <EmptyState
          icon={History}
          tone="error"
          title="Could not load activity"
          description={loadError}
          action={
            <Button variant="outline" onClick={reload}>
              Try again
            </Button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={History}
          title="No on-chain activity yet"
          description="Interact with a deployed contract (deposit, pause, withdraw), then refresh to index events."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button variant="outline" onClick={() => void handleRefresh()} disabled={syncing}>
                <RefreshCw className={cn("size-4", syncing && "animate-spin")} />
                Refresh
              </Button>
              <Button asChild>
                <Link href="/deployments">
                  <Rocket className="size-4" />
                  View deployments
                </Link>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-11">
          {groups.map(([date, list]) => (
            <section key={date}>
              <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {date}
              </h2>
              <ol className="relative space-y-4 border-l pl-8">
                {list.map((item) => {
                  const Icon = activityIcon[item.kind];
                  return (
                    <li
                      key={item.id}
                      className="animate-fade-up relative rounded-2xl border glass p-6 shadow-soft"
                    >
                      <span className="absolute -left-[37px] top-4 grid size-6 place-items-center rounded-full border bg-background text-primary">
                        <Icon className="size-3" />
                      </span>
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {item.detail}
                          </p>
                          {item.explorerTxUrl ? (
                            <a
                              href={item.explorerTxUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-flex items-center gap-1.5 font-mono text-xs text-primary hover:underline"
                            >
                              {shortAddress(item.txHash)}
                              <ExternalLink className="size-3" />
                            </a>
                          ) : (
                            <p className="mt-2 font-mono text-xs text-muted-foreground">
                              {shortAddress(item.txHash)}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            title={
                              getSupportedChain(item.chainId)?.name ??
                              `Chain ${item.chainId}`
                            }
                            className="inline-grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[8px] font-semibold text-primary ring-1 ring-inset ring-primary/20"
                          >
                            {chainShort(item.chainId).slice(0, 4)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {timeLabel(item.timestamp)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function ActivityFeed() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-11">
          <Skeleton className="h-16 w-64" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      }
    >
      <ActivityFeedInner />
    </Suspense>
  );
}
