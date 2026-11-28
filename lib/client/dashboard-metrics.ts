/**
 * Derive dashboard stats / chart / activity from wallet deployment records.
 */

import { formatEther } from "viem";

import { getSupportedChain } from "@/lib/chains";
import {
  isArchivedStatus,
  type DeploymentRecord,
} from "@/lib/deployments/types";
import { shortAddress } from "@/lib/format";

export type DashboardActivityKind =
  | "deploy"
  | "convert"
  | "pause"
  | "archive";

export type DashboardActivityItem = {
  id: string;
  kind: DashboardActivityKind;
  title: string;
  detail: string;
  at: number;
};

export type DashboardDayBucket = {
  day: string;
  /** Deploy / convert events that day. */
  deploys: number;
  /** All derived events (deploy, convert, pause, archive) that day. */
  activity: number;
};

export type DashboardMetrics = {
  chainId: number;
  chainName: string;
  nativeSymbol: string;
  activeCount: number;
  totalCount: number;
  deployedThisWeek: number;
  gasLabel: string;
  gasValue: string;
  gasDelta: string;
  hasGasData: boolean;
  /** Always 7 real day buckets (zeros included) for the activity chart. */
  weeklySeries: DashboardDayBucket[];
  weekDeployTotal: number;
  weekActivityTotal: number;
  spark: number[];
  activity: DashboardActivityItem[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const MONTH_MS = 30 * DAY_MS;

function startOfUtcDay(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function dayLabel(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
}

function formatFeeDisplay(feeWei: bigint, symbol: string): string {
  const raw = formatEther(feeWei);
  const n = Number(raw);
  if (!Number.isFinite(n) || n === 0) {
    return `0 ${symbol}`;
  }
  if (n < 0.0001) {
    return `<0.0001 ${symbol}`;
  }
  const fixed = n >= 1 ? n.toFixed(4) : n.toFixed(6);
  return `${fixed.replace(/\.?0+$/, "")} ${symbol}`;
}

function chainLabel(chainId: number): { name: string; symbol: string } {
  const chain = getSupportedChain(chainId);
  return {
    name: chain?.name ?? `Chain ${chainId}`,
    symbol: chain?.nativeCurrency.symbol ?? "ETH",
  };
}

export function filterByChain(
  records: DeploymentRecord[],
  chainId: number,
): DeploymentRecord[] {
  return records.filter((r) => r.chainId === chainId);
}

export function deriveDashboardMetrics(
  records: DeploymentRecord[],
  chainId: number,
  nowMs: number = Date.now(),
): DashboardMetrics {
  const onChain = filterByChain(records, chainId);
  const { name: chainName, symbol: nativeSymbol } = chainLabel(chainId);

  const activeCount = onChain.filter(
    (d) => !isArchivedStatus(d.status),
  ).length;
  const totalCount = onChain.length;

  const weekStart = nowMs - WEEK_MS;
  const monthStart = nowMs - MONTH_MS;

  const deployedThisWeek = onChain.filter(
    (d) => d.timestamp >= weekStart,
  ).length;

  let feeSum = BigInt(0);
  let gasRows = 0;
  for (const d of onChain) {
    if (d.timestamp < monthStart) continue;
    if (!d.feeWei) continue;
    try {
      feeSum += BigInt(d.feeWei);
      gasRows += 1;
    } catch {
      // ignore malformed legacy strings
    }
  }

  const hasGasData = gasRows > 0;
  const gasValue = hasGasData
    ? formatFeeDisplay(feeSum, nativeSymbol)
    : "—";
  const gasDelta = hasGasData
    ? `${gasRows} deploy${gasRows === 1 ? "" : "s"}`
    : "No gas data yet";
  const gasLabel = `Gas spent (${nativeSymbol} · 30d)`;

  const allActivity = deriveActivity(onChain);
  const day0 = startOfUtcDay(nowMs - 6 * DAY_MS);
  const weeklySeries: DashboardDayBucket[] = [];
  for (let i = 0; i < 7; i += 1) {
    const start = day0 + i * DAY_MS;
    const end = start + DAY_MS;
    const deploys = onChain.filter(
      (d) => d.timestamp >= start && d.timestamp < end,
    ).length;
    const activityCount = allActivity.filter(
      (a) => a.at >= start && a.at < end,
    ).length;
    weeklySeries.push({
      day: dayLabel(start),
      deploys,
      activity: activityCount,
    });
  }
  const weekDeployTotal = weeklySeries.reduce((sum, d) => sum + d.deploys, 0);
  const weekActivityTotal = weeklySeries.reduce(
    (sum, d) => sum + d.activity,
    0,
  );
  const spark = weeklySeries.map((d) => d.activity);

  const activity = allActivity.slice(0, 5);

  return {
    chainId,
    chainName,
    nativeSymbol,
    activeCount,
    totalCount,
    deployedThisWeek,
    gasLabel,
    gasValue,
    gasDelta,
    hasGasData,
    weeklySeries,
    weekDeployTotal,
    weekActivityTotal,
    spark,
    activity,
  };
}

function deriveActivity(
  records: DeploymentRecord[],
): DashboardActivityItem[] {
  const items: DashboardActivityItem[] = [];

  for (const d of records) {
    const chain = getSupportedChain(d.chainId);
    const chainShort = chain?.name ?? `chain ${d.chainId}`;
    const addr = shortAddress(d.address);

    if (d.originalDeploymentId) {
      items.push({
        id: `${d.id}:convert`,
        kind: "convert",
        title: `Converted ${d.contractName}`,
        detail: `${chainShort} · ${addr}`,
        at: d.timestamp,
      });
    } else {
      items.push({
        id: `${d.id}:deploy`,
        kind: "deploy",
        title: `Deployed ${d.contractName}`,
        detail: `${chainShort} · ${addr}`,
        at: d.timestamp,
      });
    }

    if (d.status === "paused") {
      items.push({
        id: `${d.id}:pause`,
        kind: "pause",
        title: `Paused ${d.contractName}`,
        detail: `${chainShort} · ${addr}`,
        at: d.updatedAt,
      });
    }

    if (isArchivedStatus(d.status) && d.archivedAt) {
      items.push({
        id: `${d.id}:archive`,
        kind: "archive",
        title: `Archived ${d.contractName}`,
        detail: `${chainShort} · ${addr}`,
        at: d.archivedAt,
      });
    }
  }

  items.sort((a, b) => b.at - a.at);
  return items;
}
