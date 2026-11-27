"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Plus,
  MoreHorizontal,
  ExternalLink,
  Pause,
  Play,
  Archive,
  Copy,
  Rocket,
  ShieldCheck,
  AlertTriangle,
  Hash,
  Link2,
  UserRound,
  MessageSquareText,
} from "lucide-react";
import { toast } from "sonner";
import { useAccount } from "wagmi";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { ChainIcon, ChainLabel } from "@/components/app/chain-icon";
import { EmptyState } from "@/components/app/empty-state";
import { IntegrationPack } from "@/components/app/integration-pack";
import { fetchDeployments } from "@/lib/client/deployments-api";
import type { DeploymentRecord } from "@/lib/deployments/types";
import {
  chainById,
  chainIdOf,
  deployments as seed,
  formatDate,
  shortAddress,
  type ChainId,
  type Deployment,
  type DeploymentStatus,
} from "@/lib/mock-data";
import { cn } from "@/lib/utils";

type Filter = "all" | DeploymentStatus;
type DisplayRow = Deployment & { source: "real" | "mock" };

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "archived", label: "Archived" },
];

const KNOWN_TESTNETS = new Set([43_113, 11_155_111, 84_532]);

function mapChainIdToUi(chainId: number): ChainId {
  if (chainId === 43_113 || chainId === 43_114) return "avalanche";
  if (chainId === 11_155_111) return "ethereum";
  if (chainId === 84_532) return "base";
  return "avalanche";
}

function mapDeploymentRecord(record: DeploymentRecord): DisplayRow {
  return {
    id: record.id,
    name: record.contractName,
    type: "Contract",
    chain: mapChainIdToUi(record.chainId),
    network: KNOWN_TESTNETS.has(record.chainId) ? "testnet" : "mainnet",
    address: record.address,
    status: record.status,
    deployedAt: new Date(record.timestamp).toISOString(),
    txCount: 0,
    gasUsed: "—",
    verified: true,
    txHash: record.txHash,
    deployer: record.ownerAddress,
    prompt: record.summary || "",
    source: "real",
  };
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
  const [rows, setRows] = useState<DisplayRow[]>(
    seed.map((d) => ({ ...d, source: "mock" as const })),
  );
  const [showingSample, setShowingSample] = useState(true);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<DisplayRow | null>(null);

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

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function load() {
      setLoading(true);

      if (!isConnected || !address) {
        if (!cancelled) {
          setRows(seed.map((d) => ({ ...d, source: "mock" as const })));
          setShowingSample(true);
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
        setRows(result.deployments.map(mapDeploymentRecord));
        setShowingSample(false);
      } else {
        // TODO: Surface API errors in UI once auth/session is solid
        setRows(seed.map((d) => ({ ...d, source: "mock" as const })));
        setShowingSample(true);
      }
      setLoading(false);
    }

    void load().catch(() => {
      if (!cancelled) {
        setRows(seed.map((d) => ({ ...d, source: "mock" as const })));
        setShowingSample(true);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [address, isConnected]);

  const visible = useMemo(
    () =>
      rows.filter(
        (d) =>
          (status === "all" || d.status === status) &&
          (!q ||
            `${d.name} ${d.address} ${d.type}`
              .toLowerCase()
              .includes(q.toLowerCase())),
      ),
    [rows, status, q],
  );

  const setStatus = (row: DisplayRow, s: DeploymentStatus) => {
    if (row.source === "real") {
      toast.message("Use Dashboard for on-chain pause", {
        description:
          "Pause / archive for live deployments should go through the dashboard for now.",
      });
      return;
    }
    setRows((r) => r.map((d) => (d.id === row.id ? { ...d, status: s } : d)));
    toast.success(`Contract ${s === "active" ? "resumed" : s}`);
  };

  const counts = (f: Filter) =>
    f === "all" ? rows.length : rows.filter((d) => d.status === f).length;

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-6 md:p-11">
      <PageHeader
        eyebrow="Registry"
        title="Deployments"
        description="Manage every contract you've shipped across networks."
        actions={
          <Button className="shadow-button" asChild>
            <Link href="/deploy">
              <Plus /> New deployment
            </Link>
          </Button>
        }
      />

      {showingSample && (
        <p className="rounded-2xl border border-dashed bg-muted/40 px-5 py-3 text-sm text-muted-foreground">
          Showing sample data
          {/* TODO: Connect wallet + deployments API for live registry */}
        </p>
      )}

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex rounded-2xl border bg-muted/60 p-1.5">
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
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Search deployments"
            value={q}
            onChange={(e) => setSearch({ q: e.target.value }, true)}
            placeholder="Search by name, type or address"
            className="h-9 w-full rounded-2xl border glass pl-12 pr-4 text-sm shadow-soft outline-hidden placeholder:text-muted-foreground focus:border-primary/40 focus:ring-3 focus:ring-primary/10"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border glass shadow-soft">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                <th className="px-7 py-4 font-medium">Contract</th>
                <th className="px-6 py-4 font-medium">Network</th>
                <th className="px-6 py-4 font-medium">Address</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Deployed</th>
                <th className="px-6 py-4 text-right font-medium">Txs</th>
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
                        <div className="flex items-center gap-4">
                          <Skeleton className="size-7 rounded-full" />
                          <div className="space-y-2">
                            <Skeleton className="h-3.5 w-40" />
                            <Skeleton className="h-3 w-20" />
                          </div>
                        </div>
                      </td>
                      <td className="px-6">
                        <Skeleton className="h-3.5 w-20" />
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
                      <td className="px-6">
                        <Skeleton className="ml-auto h-3.5 w-10" />
                      </td>
                      <td />
                    </tr>
                  ))
                : visible.map((d) => (
                    <tr
                      key={d.id}
                      onClick={() => setSelected(d)}
                      className="cursor-pointer transition-colors hover:bg-muted/40"
                    >
                      <td className="px-7 py-5">
                        <div className="flex items-center gap-4">
                          <ChainIcon chain={d.chain} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 font-medium text-foreground">
                              {d.name}
                              {d.verified && (
                                <ShieldCheck
                                  className="size-3.5 text-primary"
                                  aria-label="Verified"
                                />
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {d.type}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6">
                        <div className="text-foreground">
                          {chainById(d.chain).name}
                        </div>
                        <div className="text-xs capitalize text-muted-foreground">
                          {d.network}
                        </div>
                      </td>
                      <td className="px-6 font-mono text-xs text-muted-foreground">
                        {shortAddress(d.address)}
                      </td>
                      <td className="px-6">
                        <StatusBadge status={d.status} />
                      </td>
                      <td className="px-6 text-muted-foreground">
                        {formatDate(d.deployedAt)}
                      </td>
                      <td className="px-6 text-right tabular-nums text-foreground">
                        {d.txCount.toLocaleString("en-US")}
                      </td>
                      <td
                        className="px-6"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Actions for ${d.name}`}
                              className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                            >
                              <MoreHorizontal className="size-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-60">
                            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                              Copy
                            </DropdownMenuLabel>
                            <DropdownMenuItem
                              onClick={() =>
                                copy(d.address, "Contract address")
                              }
                            >
                              <Copy /> Contract address{" "}
                              <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                                {shortAddress(d.address)}
                              </span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => copy(d.txHash, "Transaction hash")}
                            >
                              <Hash /> Transaction hash{" "}
                              <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                                {shortAddress(d.txHash)}
                              </span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                copy(String(chainIdOf(d)), "Chain ID")
                              }
                            >
                              <Link2 /> Chain ID{" "}
                              <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                                {chainIdOf(d)}
                              </span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                copy(d.deployer, "Deployer address")
                              }
                            >
                              <UserRound /> Deployer address{" "}
                              <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                                {shortAddress(d.deployer)}
                              </span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => copy(d.prompt, "AI prompt")}
                            >
                              <MessageSquareText /> AI prompt
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setSelected(d)}>
                              <ExternalLink /> View details
                            </DropdownMenuItem>
                            {d.status === "active" && (
                              <DropdownMenuItem
                                onClick={() => setStatus(d, "paused")}
                              >
                                <Pause /> Pause contract
                              </DropdownMenuItem>
                            )}
                            {d.status === "paused" && (
                              <DropdownMenuItem
                                onClick={() => setStatus(d, "active")}
                              >
                                <Play /> Resume contract
                              </DropdownMenuItem>
                            )}
                            {d.status !== "archived" && (
                              <DropdownMenuItem
                                onClick={() => setStatus(d, "archived")}
                              >
                                <Archive /> Archive
                              </DropdownMenuItem>
                            )}
                            {d.status === "archived" && (
                              <DropdownMenuItem
                                onClick={() => setStatus(d, "active")}
                              >
                                <Play /> Restore
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {!loading && visible.length === 0 && (
          <EmptyState
            className="m-5 border-dashed"
            icon={q ? Search : Rocket}
            title={
              q
                ? "No contracts match your search"
                : `No ${status} contracts`
            }
            description={
              q
                ? "Try a different name, type or address."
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
        )}
      </div>

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {selected && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-4">
                  <ChainIcon chain={selected.chain} size="lg" />
                  <div>
                    <SheetTitle>{selected.name}</SheetTitle>
                    <SheetDescription>
                      {selected.type} on {chainById(selected.chain).name}{" "}
                      {selected.network}
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>
              <div className="space-y-7 px-6 pb-8">
                <dl className="grid grid-cols-2 gap-6 rounded-2xl border bg-muted/30 p-6 text-sm">
                  <div className="col-span-2">
                    <dt className="text-xs text-muted-foreground">
                      Contract address
                    </dt>
                    <dd className="mt-0.5 break-all font-mono text-xs text-foreground">
                      {selected.address}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Status</dt>
                    <dd className="mt-1">
                      <StatusBadge status={selected.status} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Network</dt>
                    <dd className="mt-1">
                      <ChainLabel chain={selected.chain} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Transactions
                    </dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                      {selected.txCount.toLocaleString("en-US")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Deploy cost</dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {selected.gasUsed}
                    </dd>
                  </div>
                </dl>
                {!selected.verified && (
                  <div className="flex gap-4 rounded-2xl border border-warning/30 bg-warning-soft p-6 text-sm">
                    <AlertTriangle className="size-4 shrink-0 text-warning" />
                    <div>
                      <p className="font-medium text-foreground">
                        Source not verified
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        Verify on the explorer so users can read your code.
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-3"
                        onClick={() => toast.success("Verification submitted")}
                      >
                        Verify now
                      </Button>
                    </div>
                  </div>
                )}
                <IntegrationPack contractName={selected.name} />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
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
