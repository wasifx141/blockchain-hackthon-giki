/**
 * Server-side deploy for MCP confirm_and_deploy.
 * Signs with PRIVATE_KEY from the server env (Foundry-style). Never accepts a key from the client.
 */

import {
  createPublicClient,
  createWalletClient,
  http,
  type Abi,
  type Chain,
  type Hex,
  type TransactionReceipt,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  avalanche,
  avalancheFuji,
  baseSepolia,
  sepolia,
} from "viem/chains";

import { getSupportedChain } from "@/lib/chains";

const VIEM_CHAIN_BY_ID: Record<number, Chain> = {
  [avalancheFuji.id]: avalancheFuji,
  [avalanche.id]: avalanche,
  [sepolia.id]: sepolia,
  [baseSepolia.id]: baseSepolia,
};

export type ServerDeployInput = {
  chainId: number;
  abi: Abi;
  bytecode: Hex;
  args?: readonly unknown[];
};

export type ServerDeployResult =
  | {
      ok: true;
      walletAddress: string;
      contractAddress: string;
      txHash: string;
      receipt: TransactionReceipt;
      gasUsed?: string;
      effectiveGasPrice?: string;
      feeWei?: string;
    }
  | { ok: false; code: string; message: string };

function readPrivateKey(): Hex | null {
  const raw = process.env.PRIVATE_KEY?.trim();
  if (!raw) return null;
  const hex = (raw.startsWith("0x") ? raw : `0x${raw}`) as Hex;
  if (!/^0x[a-fA-F0-9]{64}$/.test(hex)) return null;
  return hex;
}

function privateKeyError(): { code: string; message: string } {
  const raw = process.env.PRIVATE_KEY?.trim();
  if (!raw) {
    return {
      code: "MISSING_PRIVATE_KEY",
      message:
        "PRIVATE_KEY is not set in the AvaCore server env. Add a 0x-prefixed 64-byte hex key to .env.local for Cursor confirm-and-deploy (testnets only recommended).",
    };
  }
  const hexLen = raw.replace(/^0x/i, "").length;
  if (hexLen === 40) {
    return {
      code: "INVALID_PRIVATE_KEY",
      message:
        "PRIVATE_KEY looks like a wallet address (40 hex chars), not a private key (64 hex chars). Paste the 0x-prefixed private key in .env.local.",
    };
  }
  return {
    code: "INVALID_PRIVATE_KEY",
    message:
      "PRIVATE_KEY must be a 0x-prefixed 64-byte hex string (66 characters including 0x).",
  };
}

function resolveChain(chainId: number): Chain | null {
  const entry = getSupportedChain(chainId);
  if (!entry) return null;
  const base = VIEM_CHAIN_BY_ID[chainId];
  const rpcUrl = entry.rpcUrls[0] ?? entry.rpcUrl;
  if (!rpcUrl) return null;
  if (base) {
    return {
      ...base,
      name: entry.name,
      rpcUrls: { default: { http: [rpcUrl] } },
    };
  }
  return {
    id: entry.id,
    name: entry.name,
    nativeCurrency: entry.nativeCurrency,
    rpcUrls: { default: { http: [rpcUrl] } },
  };
}

/**
 * Broadcast a contract creation with the server PRIVATE_KEY and wait for the receipt.
 */
export async function deployWithServerKey(
  input: ServerDeployInput,
): Promise<ServerDeployResult> {
  const privateKey = readPrivateKey();
  if (!privateKey) {
    const err = privateKeyError();
    return { ok: false, code: err.code, message: err.message };
  }

  const chain = resolveChain(input.chainId);
  if (!chain) {
    return {
      ok: false,
      code: "UNSUPPORTED_CHAIN",
      message: `Chain ${input.chainId} is not supported for server deploy.`,
    };
  }

  const account = privateKeyToAccount(privateKey);
  const transport = http(chain.rpcUrls.default.http[0], {
    timeout: 45_000,
    retryCount: 2,
  });
  const publicClient = createPublicClient({ chain, transport });
  const walletClient = createWalletClient({
    account,
    chain,
    transport,
  });

  try {
    const hash = await walletClient.deployContract({
      abi: input.abi,
      bytecode: input.bytecode,
      args: input.args ? [...input.args] : [],
      account,
      chain,
    });
    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      confirmations: 1,
      timeout: 180_000,
    });
    if (receipt.status !== "success") {
      return {
        ok: false,
        code: "TX_REVERTED",
        message: `Deploy transaction reverted (${hash}).`,
      };
    }
    const contractAddress = receipt.contractAddress;
    if (!contractAddress) {
      return {
        ok: false,
        code: "NO_CONTRACT_ADDRESS",
        message: `Receipt for ${hash} has no contract address.`,
      };
    }

    const gasUsed = receipt.gasUsed?.toString();
    const effectiveGasPrice = receipt.effectiveGasPrice?.toString();
    const feeWei =
      receipt.gasUsed !== undefined && receipt.effectiveGasPrice !== undefined
        ? (receipt.gasUsed * receipt.effectiveGasPrice).toString()
        : undefined;

    return {
      ok: true,
      walletAddress: account.address,
      contractAddress,
      txHash: hash,
      receipt,
      ...(gasUsed ? { gasUsed } : {}),
      ...(effectiveGasPrice ? { effectiveGasPrice } : {}),
      ...(feeWei ? { feeWei } : {}),
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Server deploy failed.";
    return {
      ok: false,
      code: "DEPLOY_FAILED",
      message: message.slice(0, 500),
    };
  }
}
