"use client";

/**
 * Dashboard chrome: wallet + connected-chain metrics from Neon deployments.
 * Chart and activity always render from real data (zeros / empty states, never mocks).
 */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Rocket,
  CalendarDays,
  Fuel,
  Layers,
  Plus,
  MessageSquareText,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { useChainId } from "wagmi";

import { activityIcon } from "@/components/app/activity-icon";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { ActivityFeedItem } from "@/lib/activity/types";
import { fetchActivity } from "@/lib/client/activity-api";
import { deriveDashboardMetrics } from "@/lib/client/dashboard-metrics";
import { useWalletDeployments } from "@/lib/client/use-wallet-deployments";
import { getSupportedChain } from "@/lib/chains";
import { formatDateTime } from "@/lib/format";

const chartConfig = {
  activity: { label: "Activity", color: "var(--chart-1)" },
  deploys: { label: "Deploys", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function DashboardOverview() {
  const chainId = useChainId();
  const { address, isConnected, records, loading } = useWalletDeployments();

  const metrics = useMemo(
    () => deriveDashboardMetrics(records, chainId),
    [records, chainId],
  );

  const chain = getSupportedChain(chainId);
  const chainCaption = chain?.name ?? `Chain ${chainId}`;

  const [recentActivity, setRecentActivity] = useState<ActivityFeedItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);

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

  // Real on-chain events for this network (session-scoped, not wallet-gated).
  useEffect(() => {
    const controller = new AbortController();
    setActivityLoading(true);

    void fetchActivity({ limit: 40 }, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result.success) {
          setRecentActivity([]);
          setActivityLoading(false);
          return;
        }
        setRecentActivity(
          result.activity
            .filter((item) => item.chainId === chainId)
            .slice(0, 5),
        );
        setActivityLoading(false);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setRecentActivity([]);
        setActivityLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [chainId, records]);

  const connected = isConnected && Boolean(address);
  const showSpark = metrics.spark.some((v) => v > 0);
  const statsReady = connected && !loading;

  return (
    <div className="mx-auto max-w-7xl space-y-11 p-6 md:p-11">
      <PageHeader
        eyebrow="AvaCore · Overview"
        title={greeting}
        description={`Stats for ${chainCaption}. Manage pause, packs, and cross-chain convert below.`}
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
          value={
            !connected ? "—" : loading ? "…" : String(metrics.activeCount)
          }
          delta={
            !connected
              ? "connect wallet"
              : loading
                ? "loading…"
                : chainCaption
          }
          icon={Layers}
          trend="neutral"
          spark={statsReady && showSpark ? metrics.spark : undefined}
        />
        <StatCard
          label="Total deployments"
          value={
            !connected ? "—" : loading ? "…" : String(metrics.totalCount)
          }
          delta={
            !connected
              ? "connect wallet"
              : loading
                ? "loading…"
                : "on this network"
          }
          icon={Rocket}
          delay={60}
          trend="neutral"
        />
        <StatCard
          label={metrics.gasLabel}
          value={!connected || loading ? "—" : metrics.gasValue}
          delta={
            !connected
              ? "connect wallet"
              : loading
                ? "loading…"
                : metrics.gasDelta
          }
          icon={Fuel}
          positive={false}
          delay={120}
          periodLabel={
            statsReady && metrics.hasGasData ? "30d" : undefined
          }
          trend={statsReady && metrics.hasGasData ? "down" : "neutral"}
        />
        <StatCard
          label="Deployed this week"
          value={
            !connected
              ? "—"
              : loading
                ? "…"
                : String(metrics.deployedThisWeek)
          }
          delta={
            !connected
              ? "connect wallet"
              : loading
                ? "loading…"
                : chainCaption
          }
          icon={CalendarDays}
          delay={180}
          periodLabel={statsReady ? "7d" : undefined}
          trend={
            statsReady && metrics.deployedThisWeek > 0 ? "up" : "neutral"
          }
          spark={statsReady && showSpark ? metrics.spark : undefined}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border glass p-7 shadow-soft lg:col-span-2">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="eyebrow !text-foreground">Activity</h2>
              <p className="text-xs text-muted-foreground">
                {!connected
                  ? "Connect a wallet to see real activity"
                  : loading
                    ? `Loading ${chainCaption}…`
                    : `${chainCaption} · last 7 days · deploys, pauses, archives`}
              </p>
            </div>
            <div className="text-right">
              <span className="font-display text-4xl leading-none tabular-nums text-foreground">
                {!connected || loading ? "—" : metrics.weekActivityTotal}
              </span>
              {statsReady ? (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {metrics.weekDeployTotal} deploy
                  {metrics.weekDeployTotal === 1 ? "" : "s"}
                </p>
              ) : null}
            </div>
          </div>

          {/* Always keep the chart; series are real zeros when empty. */}
          <ChartContainer
            config={chartConfig}
            className="mt-4 h-[240px] w-full"
          >
            <AreaChart
              data={metrics.weeklySeries}
              margin={{ left: 0, right: 4, top: 8 }}
            >
              <defs>
                <linearGradient id="fillActivity" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--color-activity)"
                    stopOpacity={0.28}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-activity)"
                    stopOpacity={0}
                  />
                </linearGradient>
                <linearGradient id="fillDeploys" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--color-deploys)"
                    stopOpacity={0.2}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-deploys)"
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
              <YAxis
                tickLine={false}
                axisLine={false}
                width={32}
                allowDecimals={false}
                domain={[0, (max: number) => Math.max(max, 1)]}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area
                type="monotone"
                dataKey="activity"
                stroke="var(--color-activity)"
                strokeWidth={2}
                fill="url(#fillActivity)"
              />
              <Area
                type="monotone"
                dataKey="deploys"
                stroke="var(--color-deploys)"
                strokeWidth={2}
                fill="url(#fillDeploys)"
              />
            </AreaChart>
          </ChartContainer>

          {connected && !loading && metrics.weekActivityTotal === 0 ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              No activity on this network in the last 7 days yet — new deploys
              show up here immediately.
            </p>
          ) : null}
        </section>

        <section className="rounded-2xl border glass p-7 shadow-soft">
          <div className="flex items-center justify-between">
            <h2 className="eyebrow !text-foreground">Recent activity</h2>
            <Link
              href="/activity"
              className="text-xs font-medium text-primary hover:underline"
            >
              View all
            </Link>
          </div>
          {activityLoading ? (
            <p className="mt-6 text-sm text-muted-foreground" role="status">
              Loading activity…
            </p>
          ) : recentActivity.length === 0 ? (
            <p className="mt-6 text-sm text-muted-foreground">
              No on-chain events on {chainCaption} yet. Deposit, pause, or
              withdraw, then refresh on Activity.
            </p>
          ) : (
            <ol className="mt-4 space-y-6">
              {recentActivity.map((a) => {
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
                        {a.detail} · {formatDateTime(a.timestamp)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
