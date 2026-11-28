/**
 * App-facing deployment record (API + UI).
 * Client-safe — do not import Prisma here.
 */

import type { Abi, CompilerSettings } from "@/lib/pipeline/types";
import type { SimulationModel } from "@/lib/simulation/types";

export const DEPLOYMENT_STATUSES = [
  "active",
  "paused",
  "archived",
] as const;

export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

export const EXPLORER_VERIFICATION_STATUSES = [
  "unverified",
  "pending",
  "verified",
  "failed",
] as const;

export type ExplorerVerificationStatus =
  (typeof EXPLORER_VERIFICATION_STATUSES)[number];

export type DeploymentRecord = {
  id: string;
  /** Contract address (UI / pack). */
  address: string;
  txHash: string;
  chainId: number;
  contractName: string;
  abi: Abi;
  bytecode?: string;
  /**
   * Full Solidity source used at deploy time.
   * Required for “Deploy to another chain”; may be missing on legacy rows.
   */
  source?: string;
  summary?: string;
  /** AI walkthrough model; absent on legacy rows or failed generation. */
  simulation?: SimulationModel;
  /** Compiler settings from compile time; absent on legacy rows. */
  compiler?: CompilerSettings;
  /**
   * Constructor arg strings used at wallet deploy.
   * Absent on legacy / no-arg contracts.
   */
  constructorArgs?: string[];
  /** Owner wallet that deployed / verified. */
  ownerAddress: string;
  status: DeploymentStatus;
  /** Prior deployment this was converted from (same logic, other chain). */
  originalDeploymentId?: string;
  /** Receipt gasUsed as decimal bigint string. Absent on legacy rows. */
  gasUsed?: string;
  /** Receipt effectiveGasPrice (wei) as decimal bigint string. */
  effectiveGasPrice?: string;
  /** gasUsed * effectiveGasPrice (wei) as decimal bigint string. */
  feeWei?: string;
  /** Explorer source verification succeeded. */
  verified: boolean;
  /** Explorer verification lifecycle. */
  verificationStatus: ExplorerVerificationStatus;
  /** Explorer submission GUID while pending. */
  verificationGuid?: string;
  /** Last explorer error (plain language). */
  verificationError?: string;
  /** Epoch ms when verification last updated. */
  verifiedAt?: number;
  /** Epoch ms of on-chain deploy time. */
  timestamp: number;
  archivedAt?: number;
  createdAt: number;
  updatedAt: number;
};

export function isArchivedStatus(status: DeploymentStatus): boolean {
  return status === "archived";
}

export function isDeploymentStatus(value: unknown): value is DeploymentStatus {
  return (
    typeof value === "string" &&
    (DEPLOYMENT_STATUSES as readonly string[]).includes(value)
  );
}

export function isExplorerVerificationStatus(
  value: unknown,
): value is ExplorerVerificationStatus {
  return (
    typeof value === "string" &&
    (EXPLORER_VERIFICATION_STATUSES as readonly string[]).includes(value)
  );
}

/** True when this row can be recompiled for another chain. */
export function hasConvertibleSource(
  record: Pick<DeploymentRecord, "source">,
): boolean {
  return Boolean(record.source?.trim());
}
