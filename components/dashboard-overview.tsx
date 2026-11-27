"use client";

/**
 * Lovable-style dashboard chrome around the real deployments API.
 * Chart + activity use mock placeholders until analytics endpoints exist.
 */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Rocket,
  Activity as ActivityLucide,
  Fuel,
  Layers,
  Plus,
  MessageSquareText,
  ArrowRight,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { useAccount } from "wagmi";

import { activityIcon } from "@/components/app/activity-icon";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { DashboardPanel } from "@/components/dashboard-panel";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { fetchDeployments } from "@/lib/client/deployments-api";
import {
  isArchivedStatus,
  type DeploymentRecord,
} from "@/lib/deployments/types";
import {
  activity,
  formatDateTime,
  weeklyDeploys,
} from "@/lib/mock-data";

const chartConfig = {
  txs: { label: "Transactions", color: "var(--chart-1)" },
} satisfies ChartConfig;

export function DashboardOverview() {
  const { address, isConnected } = useAccount();
  const [records, setRecords] = useState<DeploymentRecord[]>([]);

  useEffect(() => {
    if (!address) {
      setRecords([]);
      return;
    }
    const controller = new AbortController();
    void (async () => {
      const result = await fetchDeployments(
        { walletAddress: address, includeArchived: true },
        { signal: controller.signal },
      );
      if (controller.signal.aborted || !result.success) return;
      setRecords(result.deployments);
    })();
    return () => controller.abort();
  }, [address]);

  const activeCount = useMemo(
    () => records.filter((d) => !isArchivedStatus(d.status)).length,
    [records],
  );
  const totalCount = records.length;

  // Avoid `new Date()` during prerender (Next cacheComponents).
  const [greeting, setGreeting] = useState("Welcome back");
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(
      hour < 12
        ? "Good morning"
        : hour < 18
          ? "Good afternoon"
          : "Good evening",
    );
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-11 p-6 md:p-11">
      <PageHeader
        eyebrow="ChainPilot · Overview"
        title={greeting}
        description="Here's what's happening across your contracts. Manage pause, packs, and cross-chain convert below."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/chat">
                <MessageSquareText /> Ask AI
              </Link>
            </Button>
            <Button className="shadow-button" asChild>
              <Link href="/deploy">
                <Plus /> New deployment
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active contracts"
          value={isConnected ? String(activeCount) : "—"}
          delta={isConnected ? `${totalCount} total` : "connect wallet"}
          icon={Layers}
        />
        <StatCard
          label="Total deployments"
          value={isConnected ? String(totalCount) : "—"}
          delta="from Neon"
          icon={Rocket}
          delay={60}
        />
        {/* TODO: Connect to real gas analytics endpoint */}
        <StatCard
          label="Gas spent (ETH · 30d)"
          value="—"
          delta="soon"
          icon={Fuel}
          positive={false}
          delay={120}
          spark={[9, 8, 7, 7, 5, 6, 4]}
        />
        {/* TODO: Connect to real interaction analytics */}
        <StatCard
          label="Contract interactions"
          value="—"
          delta="soon"
          icon={ActivityLucide}
          delay={180}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border glass p-7 shadow-soft lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="eyebrow !text-foreground">Contract interactions</h2>
              <p className="text-xs text-muted-foreground">
                {/* TODO: Replace mock chart with real analytics */}
                Sample data · last 7 days
              </p>
            </div>
            <span className="font-display text-4xl leading-none tabular-nums text-foreground">
              8,920
            </span>
          </div>
          <ChartContainer config={chartConfig} className="mt-4 h-[240px] w-full">
            <AreaChart data={weeklyDeploys} margin={{ left: 0, right: 4, top: 8 }}>
              <defs>
                <linearGradient id="fillTx" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--color-txs)"
                    stopOpacity={0.25}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-txs)"
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
              />
              <YAxis tickLine={false} axisLine={false} width={48} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area
                type="monotone"
                dataKey="txs"
                stroke="var(--color-txs)"
                strokeWidth={2}
                fill="url(#fillTx)"
              />
            </AreaChart>
          </ChartContainer>
        </section>

        <section className="rounded-2xl border glass p-7 shadow-soft">
          <div className="flex items-center justify-between">
            <h2 className="eyebrow !text-foreground">Recent activity</h2>
            <Link
              href="/history"
              className="text-xs font-medium text-primary hover:underline"
            >
              View all
            </Link>
          </div>
          {/* TODO: Derive activity from real deployments / events API */}
          <ol className="mt-4 space-y-6">
            {activity.slice(0, 5).map((a) => {
              const Icon = activityIcon[a.kind];
              return (
                <li key={a.id} className="flex gap-4">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {a.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {a.detail} · {formatDateTime(a.at)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <section className="rounded-2xl border glass p-7 shadow-soft">
        <div className="mb-6 flex items-center justify-between border-b border-border pb-6">
          <div>
            <h2 className="eyebrow !text-foreground">Your deployments</h2>
            <p className="text-xs text-muted-foreground">
              Live from Neon · pause, pack, archive, convert
            </p>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/deployments">
              All deployments <ArrowRight />
            </Link>
          </Button>
        </div>
        <DashboardPanel />
      </section>
    </div>
  );
}
