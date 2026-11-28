/**
 * Detect deposit / withdraw style entry points from a deployment ABI.
 */

import type { Abi, AbiFunction } from "viem";

export type ContractTryCapabilities = {
  /** Payable no-arg entry (deposit / tip / contribute). */
  depositFn: string | null;
  /** withdraw(uint256) */
  withdrawFn: string | null;
  /** refund() or withdrawAll() with no args */
  refundFn: string | null;
  /** balances(address) or balanceOf(address) */
  balanceFn: string | null;
};

const DEPOSIT_NAMES = ["deposit", "tip", "contribute", "fund"] as const;
const WITHDRAW_NAMES = ["withdraw"] as const;
const REFUND_NAMES = ["refund", "withdrawAll"] as const;
const BALANCE_NAMES = ["balances", "balanceOf"] as const;

function asFunctions(abi: Abi): AbiFunction[] {
  return (abi as readonly { type?: string }[])
    .filter((item): item is AbiFunction => item.type === "function")
    .map((item) => item as AbiFunction);
}

function findNamed(
  functions: AbiFunction[],
  names: readonly string[],
  predicate: (fn: AbiFunction) => boolean,
): string | null {
  for (const name of names) {
    const match = functions.find(
      (fn) => fn.name === name && predicate(fn),
    );
    if (match?.name) return match.name;
  }
  return null;
}

export function detectContractTryCapabilities(
  abi: Abi,
): ContractTryCapabilities {
  const functions = asFunctions(abi);

  const depositFn = findNamed(functions, DEPOSIT_NAMES, (fn) => {
    const inputs = fn.inputs ?? [];
    const state = fn.stateMutability;
    return inputs.length === 0 && (state === "payable" || state === "nonpayable");
  });

  // Prefer payable deposit-style; if none, still allow nonpayable no-arg deposit.
  const depositPayable = findNamed(functions, DEPOSIT_NAMES, (fn) => {
    const inputs = fn.inputs ?? [];
    return inputs.length === 0 && fn.stateMutability === "payable";
  });

  const withdrawFn = findNamed(functions, WITHDRAW_NAMES, (fn) => {
    const inputs = fn.inputs ?? [];
    return (
      inputs.length === 1 &&
      typeof inputs[0]?.type === "string" &&
      inputs[0].type.startsWith("uint")
    );
  });

  const refundFn = findNamed(functions, REFUND_NAMES, (fn) => {
    const inputs = fn.inputs ?? [];
    return inputs.length === 0;
  });

  const balanceFn = findNamed(functions, BALANCE_NAMES, (fn) => {
    const inputs = fn.inputs ?? [];
    return (
      inputs.length === 1 &&
      inputs[0]?.type === "address" &&
      (fn.stateMutability === "view" || fn.stateMutability === "pure")
    );
  });

  return {
    depositFn: depositPayable ?? depositFn,
    withdrawFn,
    refundFn,
    balanceFn,
  };
}

export function hasContractTryActions(
  caps: ContractTryCapabilities,
): boolean {
  return Boolean(caps.depositFn || caps.withdrawFn || caps.refundFn);
}
