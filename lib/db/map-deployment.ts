/**
 * Map Prisma Deployment rows → app DeploymentRecord (server-only).
 */

import type { Deployment } from "@/lib/generated/prisma";
import type { Abi } from "@/lib/pipeline/types";
import type { DeploymentRecord } from "@/lib/deployments/types";
import { normalizeSimulationModel } from "@/lib/simulation/parse";

function asAbi(value: unknown): Abi {
  if (Array.isArray(value)) {
    return value as Abi;
  }
  return [] as Abi;
}

export function mapDeploymentRow(row: Deployment): DeploymentRecord {
  const record: DeploymentRecord = {
    id: row.id,
    address: row.contractAddress,
    txHash: row.txHash,
    chainId: row.chainId,
    contractName: row.contractName,
    abi: asAbi(row.abi),
    ownerAddress: row.walletAddress,
    status: row.status,
    timestamp: row.deployedAt.getTime(),
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  };

  if (row.bytecode) {
    record.bytecode = row.bytecode;
  }
  if (row.source?.trim()) {
    record.source = row.source;
  }
  if (row.summary) {
    record.summary = row.summary;
  }
  const simulation = normalizeSimulationModel(row.simulation);
  if (simulation) {
    record.simulation = simulation;
  }
  if (row.originalDeploymentId) {
    record.originalDeploymentId = row.originalDeploymentId;
  }
  if (row.gasUsed) {
    record.gasUsed = row.gasUsed;
  }
  if (row.effectiveGasPrice) {
    record.effectiveGasPrice = row.effectiveGasPrice;
  }
  if (row.feeWei) {
    record.feeWei = row.feeWei;
  }
  if (row.archivedAt) {
    record.archivedAt = row.archivedAt.getTime();
  }

  return record;
}
