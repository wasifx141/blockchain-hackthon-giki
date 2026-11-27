/**
 * Pick the most useful ABI functions for generated viem helpers.
 * Always prefer Ownable/Pausable control surface + common vault verbs.
 */

import type { Abi, AbiItem } from "@/lib/pipeline/types";

export type AbiFunctionItem = AbiItem & {
  type: "function";
  name: string;
  stateMutability?: string;
  inputs?: Array<{ name?: string; type: string }>;
  outputs?: Array<{ name?: string; type: string }>;
};

const ALWAYS_INCLUDE = new Set([
  "owner",
  "paused",
  "pause",
  "unpause",
]);

const PREFERRED_NAMES = [
  "deposit",
  "tip",
  "contribute",
  "withdraw",
  "refund",
  "claim",
  "balanceOf",
  "balances",
  "getBalance",
  "totalDeposits",
  "transferOwnership",
  "renounceOwnership",
];

const MAX_FUNCTIONS = 12;

function isFunctionItem(item: AbiItem): item is AbiFunctionItem {
  return (
    typeof item === "object" &&
    item !== null &&
    (item as { type?: unknown }).type === "function" &&
    typeof (item as { name?: unknown }).name === "string"
  );
}

function priority(name: string): number {
  const lower = name.toLowerCase();
  if (ALWAYS_INCLUDE.has(lower)) {
    return 0;
  }
  const preferredIndex = PREFERRED_NAMES.findIndex(
    (n) => n.toLowerCase() === lower,
  );
  if (preferredIndex >= 0) {
    return 10 + preferredIndex;
  }
  return 100;
}

/**
 * Curate ABI functions for helper generation (cap ~12).
 */
export function selectAbiFunctions(abi: Abi): AbiFunctionItem[] {
  const functions = abi.filter(isFunctionItem);
  const byName = new Map<string, AbiFunctionItem>();

  for (const fn of functions) {
    const key = fn.name.toLowerCase();
    if (!byName.has(key)) {
      byName.set(key, fn);
    }
  }

  const selected: AbiFunctionItem[] = [];

  for (const name of ALWAYS_INCLUDE) {
    const fn = byName.get(name);
    if (fn) {
      selected.push(fn);
      byName.delete(name);
    }
  }

  const rest = [...byName.values()].sort(
    (a, b) => priority(a.name) - priority(b.name) || a.name.localeCompare(b.name),
  );

  for (const fn of rest) {
    if (selected.length >= MAX_FUNCTIONS) {
      break;
    }
    selected.push(fn);
  }

  return selected;
}

export function isReadFunction(fn: AbiFunctionItem): boolean {
  const mut = fn.stateMutability ?? "nonpayable";
  return mut === "view" || mut === "pure";
}

export function isWriteFunction(fn: AbiFunctionItem): boolean {
  return !isReadFunction(fn);
}
