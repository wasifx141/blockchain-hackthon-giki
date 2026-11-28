"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  Copy,
  ExternalLink,
  Hash,
  Link2,
  MoreHorizontal,
  Plus,
  Rocket,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  Wallet,
  Workflow,
} from "lucide-react";
import { toast } from "sonner";
import { useAccount } from "wagmi";

import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { EmptyState } from "@/components/app/empty-state";
import { DeploymentDetailSheet } from "@/components/deployment-detail-sheet";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { fetchDeployments } from "@/lib/client/deployments-api";
import { formatRelativeTime } from "@/lib/client/format-relative-time";
import { getSupportedChain } from "@/lib/chains";
import type { DeploymentRecord } from "@/lib/deployments/types";
import type { DeploymentStatus } from "@/lib/deployments/types";
import { cn } from "@/lib/utils";

type Filter = "all" | DeploymentStatus;

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "archived", label: "Archived" },
];

function shortAddress(value: string): string {
  if (value.length < 12) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function copy(value: string, label: string) {
  void navigator.clipboard?.writeText(value);
  toast.success(`${label} copied`, {
    description: value.length > 60 ? `${value.slice(0, 60)}…` : value,
  });
}

function parseFilter(raw: string | null): Filter {
  if (raw && ["all", "active", "paused", "archived"].includes(raw)) {
    return raw as Filter;
  }
  return "all";
}

function DeploymentsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = parseFilter(searchParams.get("status"));
  const q = searchParams.get("q") ?? "";

  const { address, isConnected } = useAccount();
  const [records, setRecords] = useState<DeploymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DeploymentRecord | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [initialAction, setInitialAction] = useState<
    "archive" | "delete" | null
  >(null);
  const [reloadToken, setReloadToken] = useState(0);

  const setSearch = useCallback(
    (patch: { status?: Filter; q?: string }, replace = false) => {
      const next = new URLSearchParams(searchParams.toString());
      if (patch.status !== undefined) {
        if (patch.status === "all") next.delete("status");
        else next.set("status", patch.status);
      }
      if (patch.q !== undefined) {
        if (!patch.q) next.delete("q");
        else next.set("q", patch.q);
      }
      const qs = next.toString();
      router[replace ? "replace" : "push"](
        qs ? `/deployments?${qs}` : "/deployments",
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

      if (!isConnected || !address) {
        if (!cancelled) {
          setRecords([]);
          setLoading(false);
        }
        return;
      }

      const result = await fetchDeployments(
        { walletAddress: address, includeArchived: true },
        { signal: controller.signal },
      );

      if (cancelled) return;

      if (result.success) {
        setRecords(result.deployments);
      } else {
        setRecords([]);
        setLoadError(result.message);
      }
      setLoading(false);
    }

    void load().catch(() => {
      if (!cancelled) {
        setRecords([]);
        setLoadError("Could not load deployments.");
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [address, isConnected, reloadToken]);

  const visible = useMemo(
    () =>
      records.filter(
        (d) =>
          (status === "all" || d.status === status) &&
          (!q ||
            `${d.contractName} ${d.address} ${d.summary ?? ""}`
              .toLowerCase()
              .includes(q.toLowerCase())),
      ),
    [records, status, q],
  );

  const counts = (f: Filter) =>
    f === "all" ? records.length : records.filter((d) => d.status === f).length;

  function openDetail(
    record: DeploymentRecord,
    action: "archive" | "delete" | null = null,
  ) {
    setSelected(record);
    setInitialAction(action);
    setSheetOpen(true);
  }

  function handleSheetOpenChange(open: boolean) {
    setSheetOpen(open);
    if (!open) {
      setInitialAction(null);
      setSelected(null);
    }
  }

  const disconnected = !isConnected || !address;

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-6 md:p-11">
      <PageHeader
        eyebrow="ChainPilot · Registry"
        title="Deployments"
        description="History of every contract you've verified and saved — pause, archive, or remove from the registry."
        actions={
          <Button className="shadow-button" asChild>
            <Link href="/deploy">
              <Plus /> New deployment
            </Link>
          </Button>
        }
      />

      {disconnected ? (
        <EmptyState
          icon={Wallet}
          title="Connect your wallet"
          description="Your verified deployments are keyed to the deployer wallet. Connect to load history and manage contracts."
          action={
            <Button variant="outline" asChild>
              <Link href="/deploy">Go to deploy</Link>
            </Button>
          }
        />
      ) : (
        <>
          {loadError ? (
            <p
              className="rounded-2xl border border-destructive/35 bg-destructive/10 px-5 py-3 text-sm text-destructive"
              role="alert"
            >
              {loadError}
            </p>
          ) : null}

          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="inline-flex flex-wrap rounded-2xl border bg-muted/60 p-1.5">
              {filters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSearch({ status: f.id })}
                  className={cn(
                    "rounded-md px-4 py-2 text-sm transition-all",
                    status === f.id
                      ? "glass font-medium text-foreground shadow-soft"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.label}{" "}
                  <span className="ml-1 text-xs tabular-nums text-muted-foreground">
                    {counts(f.id)}
                  </span>
                </button>
              ))}
            </div>
            <div className="relative md:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                aria-label="Search deployments"
                value={q}
                onChange={(e) => setSearch({ q: e.target.value }, true)}
                placeholder="Search by name or address"
                className="glass h-9 w-full rounded-2xl border pr-4 pl-12 text-sm shadow-soft outline-hidden placeholder:text-muted-foreground focus:border-primary/40 focus:ring-3 focus:ring-primary/10"
              />
            </div>
          </div>

          <div className="glass overflow-hidden rounded-2xl border shadow-soft">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                    <th className="px-7 py-4 font-medium">Contract</th>
                    <th className="px-6 py-4 font-medium">Network</th>
                    <th className="px-6 py-4 font-medium">Address</th>
                    <th className="px-6 py-4 font-medium">Status</th>
                    <th className="px-6 py-4 font-medium">Deployed</th>
                    <th className="w-12 px-6 py-4">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {loading
                    ? Array.from({ length: 5 }).map((_, i) => (
                        <tr key={i}>
                          <td className="px-7 py-6">
                            <div className="space-y-2">
                              <Skeleton className="h-3.5 w-40" />
                              <Skeleton className="h-3 w-24" />
                            </div>
                          </td>
                          <td className="px-6">
                            <Skeleton className="h-3.5 w-24" />
                          </td>
                          <td className="px-6">
                            <Skeleton className="h-3.5 w-28" />
                          </td>
                          <td className="px-6">
                            <Skeleton className="h-5 w-16 rounded-full" />
                          </td>
                          <td className="px-6">
                            <Skeleton className="h-3.5 w-20" />
                          </td>
                          <td />
                        </tr>
                      ))
                    : visible.map((d) => {
                        const chain = getSupportedChain(d.chainId);
                        return (
                          <tr
                            key={d.id}
                            onClick={() => openDetail(d)}
                            className="cursor-pointer transition-colors hover:bg-muted/40"
                          >
                            <td className="px-7 py-5">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 font-medium text-foreground">
                                  {d.contractName}
                                  <ShieldCheck
                                    className="size-3.5 text-primary"
                                    aria-label="Verified"
                                  />
                                </div>
                                {d.summary ? (
                                  <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                    {d.summary}
                                  </div>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-6">
                              <div className="text-foreground">
                                {chain?.name ?? `Chain ${d.chainId}`}
                              </div>
                              <div className="font-mono text-xs text-muted-foreground">
                                {d.chainId}
                              </div>
                            </td>
                            <td className="px-6 font-mono text-xs text-muted-foreground">
                              {shortAddress(d.address)}
                            </td>
                            <td className="px-6">
                              <StatusBadge status={d.status} />
                            </td>
                            <td className="px-6 text-muted-foreground">
                              {formatRelativeTime(d.timestamp)}
                            </td>
                            <td
                              className="px-6"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button
                                    type="button"
                                    aria-label={`Actions for ${d.contractName}`}
                                    className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                                  >
                                    <MoreHorizontal className="size-4" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                  align="end"
                                  className="w-56"
                                >
                                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                                    Copy
                                  </DropdownMenuLabel>
                                  <DropdownMenuItem
                                    onClick={() =>
                                      copy(d.address, "Contract address")
                                    }
                                  >
                                    <Copy /> Address
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() =>
                                      copy(d.txHash, "Transaction hash")
                                    }
                                  >
                                    <Hash /> Tx hash
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() =>
                                      copy(String(d.chainId), "Chain ID")
                                    }
                                  >
                                    <Link2 /> Chain ID
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() =>
                                      copy(d.ownerAddress, "Owner address")
                                    }
                                  >
                                    <UserRound /> Owner
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => openDetail(d)}
                                  >
                                    <ExternalLink /> View details
                                  </DropdownMenuItem>
                                  {d.simulation ? (
                                    <DropdownMenuItem asChild>
                                      <Link
                                        href={`/simulate?deploymentId=${encodeURIComponent(d.id)}`}
                                      >
                                        <Workflow /> View simulation
                                      </Link>
                                    </DropdownMenuItem>
                                  ) : null}
                                  {d.status !== "archived" ? (
                                    <DropdownMenuItem
                                      onClick={() => openDetail(d, "archive")}
                                    >
                                      <Archive /> Archive
                                    </DropdownMenuItem>
                                  ) : null}
                                  <DropdownMenuItem
                                    onClick={() => openDetail(d, "delete")}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 /> Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            </div>

            {!loading && records.length === 0 && !loadError ? (
              <EmptyState
                className="m-5 border-dashed"
                icon={Rocket}
                title="No deployments yet"
                description="Compile and deploy a contract — verified deploys appear here automatically."
                action={
                  <Button className="shadow-button" asChild>
                    <Link href="/deploy">
                      <Plus /> New deployment
                    </Link>
                  </Button>
                }
              />
            ) : null}

            {!loading && records.length > 0 && visible.length === 0 ? (
              <EmptyState
                className="m-5 border-dashed"
                icon={Search}
                title={
                  q
                    ? "No contracts match your search"
                    : `No ${status} contracts`
                }
                description={
                  q
                    ? "Try a different name or address."
                    : "Contracts with this status will appear here."
                }
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push("/deployments")}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : null}
          </div>
        </>
      )}

      {address ? (
        <DeploymentDetailSheet
          record={selected}
          walletAddress={address}
          open={sheetOpen}
          onOpenChange={handleSheetOpenChange}
          onChanged={reload}
          initialAction={initialAction}
        />
      ) : null}
    </div>
  );
}

export default function DeploymentsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-8 p-6 md:p-11">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      }
    >
      <DeploymentsPageInner />
    </Suspense>
  );
}
