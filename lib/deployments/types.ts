/**
 * App-facing deployment record (API + UI).
 * Client-safe — do not import Prisma here.
 */

import type { Abi } from "@/lib/pipeline/types";
import type { SimulationModel } from "@/lib/simulation/types";

export const DEPLOYMENT_STATUSES = [
  "active",
  "paused",
  "archived",
] as const;

export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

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

/** True when this row can be recompiled for another chain. */
export function hasConvertibleSource(
  record: Pick<DeploymentRecord, "source">,
): boolean {
  return Boolean(record.source?.trim());
}
