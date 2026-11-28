/**
 * Post-deploy verification — never call success UI until these pass.
 */

import {
  getAddress,
  isAddressEqual,
  type Abi,
  type Address,
  type Hex,
  type PublicClient,
  type TransactionReceipt,
} from "viem";

import type { DeployArtifacts } from "@/lib/deploy/types";
import type { DeployErrorCode } from "@/lib/deploy/types";

export type VerifyDeploymentInput = {
  publicClient: PublicClient;
  receipt: TransactionReceipt;
  artifacts: DeployArtifacts;
  expectedOwner: Address;
  txHash: Hex;
};

export type VerifyDeploymentSuccess = {
  ok: true;
  address: Address;
  txHash: Hex;
  owner: Address;
};

export type VerifyDeploymentFailure = {
  ok: false;
  code: DeployErrorCode;
  message: string;
};

export type VerifyDeploymentResult =
  | VerifyDeploymentSuccess
  | VerifyDeploymentFailure;

/**
 * Confirm receipt success, non-empty code, and owner() === deployer.
 */
export async function verifyDeployedContract(
  input: VerifyDeploymentInput,
): Promise<VerifyDeploymentResult> {
  const { publicClient, receipt, artifacts, expectedOwner, txHash } = input;

  if (receipt.status !== "success") {
    return {
      ok: false,
      code: "TX_FAILED",
      message:
        "Transaction mined but failed (receipt.status !== success). Not treating this as deployed.",
    };
  }

  const contractAddress = receipt.contractAddress;
  if (!contractAddress) {
    return {
      ok: false,
      code: "EMPTY_BYTECODE",
      message:
        "Receipt has no contractAddress. Creation may have failed or been a regular call.",
    };
  }

  let code: Hex | undefined;
  try {
    code = await publicClient.getCode({ address: contractAddress });
  } catch (error) {
    const raw =
      error instanceof Error ? error.message : "getCode failed after deploy.";
    const lower = raw.toLowerCase();
    const rateLimited =
      lower.includes("rate limit") ||
      lower.includes("rate-limited") ||
      lower.includes("request exceeds defined limit") ||
      lower.includes("exceeds defined limit") ||
      lower.includes("429");
    return {
      ok: false,
      code: "INTERNAL_ERROR",
      message: rateLimited
        ? "RPC rate-limited while verifying bytecode. The transaction may still be on-chain — wait a few seconds and retry Deploy, or check the explorer with your tx hash."
        : `getCode failed: ${raw}`,
    };
  }

  if (!code || code === "0x" || code === "0x0") {
    return {
      ok: false,
      code: "EMPTY_BYTECODE",
      message:
        "getCode returned empty bytecode at the receipt address. Not treating this as deployed.",
    };
  }

  const hasOwner = (artifacts.abi as Abi).some(
    (item) =>
      item &&
      typeof item === "object" &&
      (item as { type?: string; name?: string }).type === "function" &&
      (item as { name?: string }).name === "owner",
  );

  // Pasted contracts often have no Ownable. The deploy is still real:
  // record the wallet that sent the transaction.
  if (!hasOwner) {
    return {
      ok: true,
      address: contractAddress,
      txHash,
      owner: getAddress(expectedOwner),
    };
  }

  let owner: Address;
  try {
    owner = (await publicClient.readContract({
      address: contractAddress,
      abi: artifacts.abi as Abi,
      functionName: "owner",
      args: [],
    })) as Address;
  } catch (error) {
    return {
      ok: false,
      code: "OWNER_MISMATCH",
      message:
        error instanceof Error
          ? `Could not read owner(): ${error.message}`
          : "Could not read owner() on the deployed contract.",
    };
  }

  const expected = getAddress(expectedOwner);
  const actual = getAddress(owner);
  if (!isAddressEqual(expected, actual)) {
    return {
      ok: false,
      code: "OWNER_MISMATCH",
      message: `owner() is ${actual}, but your connected wallet is ${expected}.`,
    };
  }

  return {
    ok: true,
    address: contractAddress,
    txHash,
    owner: actual,
  };
}
