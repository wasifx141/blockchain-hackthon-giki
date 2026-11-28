/**
 * Pre-deployment safety gates (Phase 5 sub-phase C).
 * All gates must pass before the wallet popup may open.
 */

import {
  encodeDeployData,
  formatEther,
  type Abi,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";

import { getSupportedChain } from "@/lib/chains";
import type { ConstructorInput } from "@/lib/pipeline/types";
import type {
  DeployArtifacts,
  DeployGateId,
  DeployGateResult,
} from "@/lib/deploy/types";

/** Fuji faucets — keep in sync with README. */
export const FUJI_FAUCET_LINKS = [
  {
    label: "Avalanche community faucet",
    href: "https://faucet-community.avax-test.network/",
  },
  {
    label: "Chainlink Fuji faucet",
    href: "https://faucets.chain.link/fuji",
  },
  {
    label: "QuickNode Fuji faucet",
    href: "https://faucet.quicknode.com/avalanche/fuji",
  },
] as const;

/** Extra headroom on estimated fee (20%): fee * 12000 / 10000. */
export const GAS_FEE_BUFFER_BPS = BigInt(12_000);
export const GAS_FEE_BUFFER_DENOM = BigInt(10_000);

export const DEPLOY_GATE_ORDER: readonly DeployGateId[] = [
  "wallet",
  "chain",
  "mainnetRisk",
  "constructorArgs",
  "simulation",
  "balance",
  "immutableAck",
] as const;

export const DEPLOY_GATE_LABELS: Record<DeployGateId, string> = {
  wallet: "Wallet connected",
  chain: "Correct network",
  mainnetRisk: "Mainnet risk acknowledged",
  constructorArgs: "Constructor arguments",
  simulation: "Deployment simulation",
  balance: "Gas balance",
  immutableAck: "Immutability confirmation",
};

export type ParsedConstructorArgs =
  | { ok: true; args: unknown[] }
  | { ok: false; message: string };

export function parseConstructorArgs(
  inputs: readonly ConstructorInput[],
  rawValues: readonly string[],
): ParsedConstructorArgs {
  if (inputs.length === 0) {
    return { ok: true, args: [] };
  }
  const args: unknown[] = [];
  for (let i = 0; i < inputs.length; i += 1) {
    const input = inputs[i];
    const raw = rawValues[i]?.trim() ?? "";
    if (!raw) {
      return {
        ok: false,
        message: `Missing constructor argument “${input.name || `arg${i}`}” (${input.type}).`,
      };
    }
    try {
      if (input.type.startsWith("uint") || input.type.startsWith("int")) {
        args.push(BigInt(raw));
        continue;
      }
      if (input.type === "bool") {
        if (raw !== "true" && raw !== "false" && raw !== "1" && raw !== "0") {
          return {
            ok: false,
            message: `Constructor bool “${input.name || `arg${i}`}” must be true/false.`,
          };
        }
        args.push(raw === "true" || raw === "1");
        continue;
      }
      if (input.type === "address") {
        if (!/^0x[a-fA-F0-9]{40}$/.test(raw)) {
          return {
            ok: false,
            message: `Constructor address “${input.name || `arg${i}`}” is invalid.`,
          };
        }
        args.push(raw);
        continue;
      }
      args.push(raw);
    } catch {
      return {
        ok: false,
        message: `Could not parse constructor argument “${input.name || `arg${i}`}” as ${input.type}.`,
      };
    }
  }
  return { ok: true, args };
}

export type SimulationOutcome =
  | {
      status: "ok";
      gas: bigint;
      estimatedFeeWei: bigint;
      estimatedFeeLabel: string;
    }
  | {
      status: "fail";
      message: string;
    };

export type SimulateDeployParams = {
  publicClient: PublicClient;
  account: Address;
  artifacts: DeployArtifacts;
  args: unknown[];
};

/**
 * Encode creation bytecode and estimateGas. Failure means the deploy would revert.
 */
export async function simulateContractDeploy(
  params: SimulateDeployParams,
): Promise<SimulationOutcome> {
  const { publicClient, account, artifacts, args } = params;

  let data: Hex;
  try {
    data = encodeDeployData({
      abi: artifacts.abi as Abi,
      bytecode: artifacts.bytecode as Hex,
      args,
    });
  } catch (error) {
    return {
      status: "fail",
      message:
        error instanceof Error
          ? `Could not encode deploy data: ${error.message}`
          : "Could not encode deploy data.",
    };
  }

  try {
    const gas = await publicClient.estimateGas({
      account,
      data,
    });

    let feePerGas = BigInt(0);
    try {
      const fees = await publicClient.estimateFeesPerGas();
      feePerGas =
        fees.maxFeePerGas ??
        fees.gasPrice ??
        (await publicClient.getGasPrice());
    } catch {
      feePerGas = await publicClient.getGasPrice();
    }

    const estimatedFeeWei =
      (gas * feePerGas * GAS_FEE_BUFFER_BPS) / GAS_FEE_BUFFER_DENOM;

    return {
      status: "ok",
      gas,
      estimatedFeeWei,
      estimatedFeeLabel: `${formatEther(estimatedFeeWei)} AVAX (incl. ~20% buffer)`,
    };
  } catch (error) {
    const message = extractRevertMessage(error);
    return {
      status: "fail",
      message: message || "Deployment simulation reverted.",
    };
  }
}

function extractRevertMessage(error: unknown): string {
  if (!error || typeof error !== "object") {
    return error instanceof Error ? error.message : "Simulation failed.";
  }
  const row = error as {
    shortMessage?: string;
    message?: string;
    details?: string;
    cause?: { shortMessage?: string; message?: string; details?: string };
  };
  return (
    row.shortMessage ||
    row.cause?.shortMessage ||
    row.details ||
    row.cause?.details ||
    row.message ||
    row.cause?.message ||
    "Simulation failed."
  );
}

export type PreflightInput = {
  isConnected: boolean;
  walletAddress?: string;
  walletChainId: number;
  targetChainId: number;
  mainnetRiskAcknowledged: boolean;
  immutableAck: boolean;
  constructorParsed: ParsedConstructorArgs;
  simulation:
    | { status: "idle" }
    | { status: "running" }
    | { status: "ok"; estimatedFeeWei: bigint; estimatedFeeLabel: string }
    | { status: "fail"; message: string }
    | { status: "skipped"; message: string };
  balanceWei?: bigint;
  balanceLoading?: boolean;
};

export function evaluateDeployGates(input: PreflightInput): DeployGateResult[] {
  const target = getSupportedChain(input.targetChainId);
  const gates: DeployGateResult[] = [];

  gates.push(
    input.isConnected
      ? { id: "wallet", ok: true, message: "Wallet connected." }
      : {
          id: "wallet",
          ok: false,
          message: "Connect your wallet to continue.",
        },
  );

  if (!input.isConnected) {
    gates.push({
      id: "chain",
      ok: false,
      message: "Connect a wallet before checking the network.",
    });
  } else if (!target) {
    gates.push({
      id: "chain",
      ok: false,
      message: "Target chain is not supported by ChainPilot.",
    });
  } else if (input.walletChainId !== input.targetChainId) {
    gates.push({
      id: "chain",
      ok: false,
      message: `Switch to ${target.name} (chain ID ${target.id}).`,
    });
  } else {
    gates.push({
      id: "chain",
      ok: true,
      message: `On ${target.name}.`,
    });
  }

  if (!target?.requiresRiskAcknowledgement) {
    gates.push({
      id: "mainnetRisk",
      ok: true,
      message: "Testnet — no mainnet risk acknowledgment required.",
    });
  } else if (input.mainnetRiskAcknowledged) {
    gates.push({
      id: "mainnetRisk",
      ok: true,
      message: "Mainnet risk acknowledged.",
    });
  } else {
    gates.push({
      id: "mainnetRisk",
      ok: false,
      message:
        "Acknowledge Avalanche mainnet risk before deploying with real AVAX.",
    });
  }

  gates.push(
    input.constructorParsed.ok
      ? {
          id: "constructorArgs",
          ok: true,
          message:
            input.constructorParsed.args.length === 0
              ? "No constructor arguments required."
              : "Constructor arguments look valid.",
        }
      : {
          id: "constructorArgs",
          ok: false,
          message: input.constructorParsed.message,
        },
  );

  if (input.simulation.status === "idle") {
    gates.push({
      id: "simulation",
      ok: false,
      message: "Waiting to simulate deployment…",
    });
  } else if (input.simulation.status === "running") {
    gates.push({
      id: "simulation",
      ok: false,
      message: "Simulating deployment…",
    });
  } else if (input.simulation.status === "skipped") {
    gates.push({
      id: "simulation",
      ok: false,
      message: input.simulation.message,
    });
  } else if (input.simulation.status === "fail") {
    gates.push({
      id: "simulation",
      ok: false,
      message: input.simulation.message,
    });
  } else {
    gates.push({
      id: "simulation",
      ok: true,
      message: `Simulation ok · est. ${input.simulation.estimatedFeeLabel}`,
    });
  }

  if (input.balanceLoading) {
    gates.push({
      id: "balance",
      ok: false,
      message: "Checking native balance…",
    });
  } else if (input.balanceWei === undefined) {
    gates.push({
      id: "balance",
      ok: false,
      message: input.isConnected
        ? "Could not read native balance yet."
        : "Connect a wallet to check gas balance.",
    });
  } else if (
    input.simulation.status !== "ok" ||
    input.simulation.estimatedFeeWei === undefined
  ) {
    gates.push({
      id: "balance",
      ok: false,
      message: "Gas estimate required before balance check.",
    });
  } else if (input.balanceWei < input.simulation.estimatedFeeWei) {
    const symbol = target?.nativeCurrency.symbol ?? "AVAX";
    gates.push({
      id: "balance",
      ok: false,
      message: `Insufficient ${symbol}: have ${formatEther(input.balanceWei)}, need ~${formatEther(input.simulation.estimatedFeeWei)}.`,
    });
  } else {
    gates.push({
      id: "balance",
      ok: true,
      message: `Balance ${formatEther(input.balanceWei)} ${target?.nativeCurrency.symbol ?? "AVAX"} covers estimated gas.`,
    });
  }

  gates.push(
    input.immutableAck
      ? {
          id: "immutableAck",
          ok: true,
          message: "Immutability acknowledged.",
        }
      : {
          id: "immutableAck",
          ok: false,
          message:
            "Confirm you understand the contract will be immutable once deployed.",
        },
  );

  return gates;
}

export function allGatesPass(gates: readonly DeployGateResult[]): boolean {
  return gates.length > 0 && gates.every((gate) => gate.ok);
}

/**
 * Gates that must pass before leaving the safety-checks stage for Review.
 * Excludes `immutableAck` — that confirmation lives on the Review screen.
 */
export function preReviewGatesPass(
  gates: readonly DeployGateResult[],
): boolean {
  const relevant = gates.filter((gate) => gate.id !== "immutableAck");
  return relevant.length > 0 && relevant.every((gate) => gate.ok);
}

export function gateById(
  gates: readonly DeployGateResult[],
  id: DeployGateId,
): DeployGateResult | undefined {
  return gates.find((gate) => gate.id === id);
}
