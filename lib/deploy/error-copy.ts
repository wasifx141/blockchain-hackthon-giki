/**
 * Central user-facing copy for deploy flow errors (Phase 5 sub-phase E).
 */

import type { DeployErrorCode, DeployFlowError } from "@/lib/deploy/types";

export const DEPLOY_ERROR_COPY: Record<DeployErrorCode, string> = {
  WALLET_DISCONNECTED: "Connect your wallet to continue.",
  WRONG_CHAIN:
    "Your wallet is on the wrong network. Switch to the chain this contract was compiled for.",
  MAINNET_LOCKED:
    "Acknowledge Avalanche mainnet risk before deploying with real AVAX.",
  UNSUPPORTED_CHAIN:
    "That chain is not supported by ChainPilot. Use Avalanche Fuji or C-Chain.",
  SIMULATION_REVERT:
    "Deployment simulation reverted. Fix the contract or constructor args before trying again.",
  INSUFFICIENT_GAS:
    "Your native balance is too low to cover the estimated gas fee.",
  MISSING_CONSTRUCTOR_ARGS:
    "Fill every constructor argument before deploying.",
  IMMUTABLE_ACK_REQUIRED:
    "Confirm you understand the contract will be immutable once deployed.",
  USER_REJECTED: "You rejected the transaction in your wallet. Nothing was deployed.",
  TX_FAILED:
    "The transaction failed on-chain. ChainPilot will not mark this as deployed.",
  EMPTY_BYTECODE:
    "No contract code was found at the receipt address. Not treating this as deployed.",
  OWNER_MISMATCH:
    "owner() does not match your connected wallet. Not treating this as a successful ChainPilot deploy.",
  COMPILE_FAILED:
    "Compilation failed. Fix the Solidity (or use Fix in chat) and compile again.",
  NO_DRAFT: "No contract draft loaded. Generate one in /chat or paste source.",
  DB_ERROR:
    "On-chain deploy verified, but saving to the database failed. The contract is live — fix DATABASE_URL / Neon and retry saving from a redeploy, or check /api/deployments.",
  INTERNAL_ERROR: "Something went wrong in the deploy flow. Try again.",
};

export const DEPLOY_STEP_LOADING_COPY = {
  compiling: "Compiling…",
  simulating: "Simulating…",
  deploying: "Confirm in wallet…",
  confirming: "Waiting for confirmation…",
  verifying: "Verifying on-chain and saving…",
} as const;

export function messageForDeployError(
  error: Pick<DeployFlowError, "code" | "message">,
): string {
  const fallback = DEPLOY_ERROR_COPY[error.code] ?? DEPLOY_ERROR_COPY.INTERNAL_ERROR;
  // Prefer structured message when it adds detail beyond the generic copy.
  if (error.message && error.message.trim() && error.message !== fallback) {
    return error.message;
  }
  return fallback;
}

/**
 * Map wagmi / viem wallet errors into DeployFlowError codes.
 */
export function classifyWalletDeployError(error: unknown): DeployFlowError {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Wallet deploy failed.";

  const lower = raw.toLowerCase();
  if (
    lower.includes("user rejected") ||
    lower.includes("user denied") ||
    lower.includes("rejected the request") ||
    lower.includes("request rejected") ||
    lower.includes("action_rejected")
  ) {
    return {
      code: "USER_REJECTED",
      message: DEPLOY_ERROR_COPY.USER_REJECTED,
      causeCode: "USER_REJECTED",
    };
  }

  if (lower.includes("insufficient funds") || lower.includes("exceeds balance")) {
    return {
      code: "INSUFFICIENT_GAS",
      message: raw,
      causeCode: "INSUFFICIENT_FUNDS",
    };
  }

  if (
    lower.includes("rate limit") ||
    lower.includes("rate-limited") ||
    lower.includes("too many requests") ||
    lower.includes("429") ||
    lower.includes("request exceeds defined limit") ||
    lower.includes("exceeds defined limit")
  ) {
    return {
      code: "INTERNAL_ERROR",
      message:
        "The wallet's Fuji RPC refused the request (rate limit on api.avax-test.network). Approve the network prompt so MetaMask uses ChainPilot's RPC, then deploy again.",
      causeCode: "RPC_RATE_LIMITED",
      details: [raw.slice(0, 280)],
    };
  }

  return {
    code: "INTERNAL_ERROR",
    message: raw,
    causeCode: "WALLET_ERROR",
  };
}
