/**
 * App-facing deployment record (API + UI).
 * Client-safe — do not import Prisma here.
 */

import type { Abi } from "@/lib/pipeline/types";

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
  summary?: string;
  /** Owner wallet that deployed / verified. */
  ownerAddress: string;
  status: DeploymentStatus;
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
