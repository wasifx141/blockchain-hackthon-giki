/**
 * Human-readable titles / details for indexed contract events.
 */

import { formatEther } from "viem";

import type {
  ActivityEventKind,
  ActivityFeedItem,
} from "@/lib/activity/types";
import { getSupportedChain } from "@/lib/chains";
import { shortAddress } from "@/lib/format";

export type FormattedActivityEvent = {
  kind: ActivityEventKind;
  title: string;
  detail: string;
};

const ACTOR_KEYS = [
  "account",
  "from",
  "owner",
  "sender",
  "user",
  "newOwner",
  "previousOwner",
  "to",
] as const;

function isAddressLike(value: unknown): value is string {
  return typeof value === "string" && /^0x[a-fA-F0-9]{40}$/.test(value);
}

/** Pick a primary actor address from decoded event args. */
export function extractUserAddress(
  args: Record<string, unknown>,
): string | null {
  for (const key of ACTOR_KEYS) {
    const value = args[key];
    if (isAddressLike(value)) {
      return value.toLowerCase();
    }
  }
  return null;
}

function nativeSymbol(chainId: number): string {
  return getSupportedChain(chainId)?.nativeCurrency.symbol ?? "ETH";
}

function asBigInt(value: unknown): bigint | null {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isFinite(value)) {
    return BigInt(Math.trunc(value));
  }
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    try {
      return BigInt(value.trim());
    } catch {
      return null;
    }
  }
  return null;
}

function formatNativeAmount(value: unknown, chainId: number): string {
  const amount = asBigInt(value);
  const symbol = nativeSymbol(chainId);
  if (amount === null) {
    return `? ${symbol}`;
  }
  const raw = formatEther(amount);
  const n = Number(raw);
  if (!Number.isFinite(n) || n === 0) {
    return `0 ${symbol}`;
  }
  if (n > 0 && n < 0.0001) {
    return `<0.0001 ${symbol}`;
  }
  const fixed = n >= 1 ? n.toFixed(4) : n.toFixed(6);
  return `${fixed.replace(/\.?0+$/, "")} ${symbol}`;
}

function addrLabel(value: unknown): string {
  if (isAddressLike(value)) {
    return shortAddress(value);
  }
  return "Someone";
}

export function eventNameToKind(eventName: string): ActivityEventKind {
  switch (eventName) {
    case "Deposited":
    case "Tipped":
      return "deposit";
    case "Withdrawn":
      return "withdraw";
    case "Paused":
      return "pause";
    case "Unpaused":
      return "unpause";
    case "OwnershipTransferred":
      return "ownership";
    case "Transfer":
      return "transfer";
    default:
      return "other";
  }
}

function truncateDetail(text: string, max = 120): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function genericDetail(args: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(args)) {
    if (key.startsWith("_")) continue;
    if (isAddressLike(value)) {
      parts.push(`${key}=${shortAddress(value)}`);
      continue;
    }
    const asInt = asBigInt(value);
    if (asInt !== null) {
      parts.push(`${key}=${asInt.toString()}`);
      continue;
    }
    if (typeof value === "string" || typeof value === "boolean") {
      parts.push(`${key}=${String(value)}`);
    }
  }
  return truncateDetail(parts.join(", ") || "No decoded arguments");
}

/**
 * Build a human-readable title + detail for an activity feed row.
 */
export function formatContractEvent(input: {
  eventName: string;
  args: Record<string, unknown>;
  chainId: number;
  contractName?: string;
}): FormattedActivityEvent {
  const { eventName, args, chainId, contractName } = input;
  const kind = eventNameToKind(eventName);
  const contract = contractName?.trim() || "contract";

  switch (eventName) {
    case "Deposited":
    case "Tipped": {
      const who = addrLabel(args.account ?? args.from);
      const amount = formatNativeAmount(args.amount ?? args.value, chainId);
      const verb = eventName === "Tipped" ? "tipped" : "deposited";
      return {
        kind,
        title: `${who} ${verb} ${amount}`,
        detail: contract,
      };
    }
    case "Withdrawn": {
      const who = addrLabel(args.account ?? args.to ?? args.from);
      const amount = formatNativeAmount(args.amount ?? args.value, chainId);
      return {
        kind,
        title: `${who} withdrew ${amount}`,
        detail: contract,
      };
    }
    case "Paused":
      return {
        kind,
        title: "Owner paused the contract",
        detail: contract,
      };
    case "Unpaused":
      return {
        kind,
        title: "Owner unpaused the contract",
        detail: contract,
      };
    case "OwnershipTransferred": {
      const next = addrLabel(args.newOwner);
      return {
        kind,
        title: `Ownership transferred to ${next}`,
        detail: contract,
      };
    }
    case "Transfer": {
      const from = addrLabel(args.from);
      const to = addrLabel(args.to);
      const amount = formatNativeAmount(args.value ?? args.amount, chainId);
      return {
        kind,
        title: `${from} transferred ${amount} to ${to}`,
        detail: contract,
      };
    }
    default:
      return {
        kind,
        title: eventName,
        detail: truncateDetail(`${contract} · ${genericDetail(args)}`),
      };
  }
}

/** Explorer tx URL for a supported chain, or null. */
export function explorerTxUrl(
  chainId: number,
  txHash: string,
): string | null {
  const chain = getSupportedChain(chainId);
  if (!chain || !txHash) return null;
  return `${chain.explorer.url}/tx/${txHash}`;
}

/** Map a stored event row → API/UI activity feed item. */
export function toActivityFeedItem(row: {
  id: string;
  deploymentId: string;
  contractName: string;
  chainId: number;
  eventName: string;
  args: Record<string, unknown>;
  txHash: string;
  blockNumber: string;
  logIndex: number;
  timestamp: Date | number;
  userAddress: string | null;
}): ActivityFeedItem {
  const formatted = formatContractEvent({
    eventName: row.eventName,
    args: row.args,
    chainId: row.chainId,
    contractName: row.contractName,
  });
  const timestampMs =
    row.timestamp instanceof Date
      ? row.timestamp.getTime()
      : row.timestamp;
  return {
    id: row.id,
    deploymentId: row.deploymentId,
    contractName: row.contractName,
    chainId: row.chainId,
    eventName: row.eventName,
    kind: formatted.kind,
    title: formatted.title,
    detail: formatted.detail,
    args: row.args,
    txHash: row.txHash,
    blockNumber: row.blockNumber,
    logIndex: row.logIndex,
    timestamp: timestampMs,
    userAddress: row.userAddress,
    explorerTxUrl: explorerTxUrl(row.chainId, row.txHash),
  };
}
