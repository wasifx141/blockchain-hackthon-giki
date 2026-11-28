/**
 * Map Prisma Deployment rows → app DeploymentRecord (server-only).
 */

import type { Deployment } from "@/lib/generated/prisma";
import type { Abi, CompilerSettings } from "@/lib/pipeline/types";
import {
  isExplorerVerificationStatus,
  type DeploymentRecord,
} from "@/lib/deployments/types";
import { normalizeSimulationModel } from "@/lib/simulation/parse";

function asAbi(value: unknown): Abi {
  if (Array.isArray(value)) {
    return value as Abi;
  }
  return [] as Abi;
}

function asCompilerSettings(value: unknown): CompilerSettings | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const row = value as Record<string, unknown>;
  const optimizer = row.optimizer;
  if (
    typeof row.version !== "string" ||
    typeof row.evmVersion !== "string" ||
    !optimizer ||
    typeof optimizer !== "object" ||
    Array.isArray(optimizer)
  ) {
    return undefined;
  }
  const opt = optimizer as Record<string, unknown>;
  if (typeof opt.enabled !== "boolean" || typeof opt.runs !== "number") {
    return undefined;
  }
  return {
    version: row.version,
    evmVersion: row.evmVersion,
    optimizer: { enabled: opt.enabled, runs: opt.runs },
  };
}

function asConstructorArgs(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  if (!value.every((item) => typeof item === "string")) {
    return undefined;
  }
  return value as string[];
}

export function mapDeploymentRow(row: Deployment): DeploymentRecord {
  const verificationStatus = isExplorerVerificationStatus(row.verificationStatus)
    ? row.verificationStatus
    : "unverified";

  const record: DeploymentRecord = {
    id: row.id,
    address: row.contractAddress,
    txHash: row.txHash,
    chainId: row.chainId,
    contractName: row.contractName,
    abi: asAbi(row.abi),
    ownerAddress: row.walletAddress,
    status: row.status,
    verified: Boolean(row.verified),
    verificationStatus,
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
  const compiler = asCompilerSettings(row.compiler);
  if (compiler) {
    record.compiler = compiler;
  }
  const constructorArgs = asConstructorArgs(row.constructorArgs);
  if (constructorArgs) {
    record.constructorArgs = constructorArgs;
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
  if (row.verificationGuid) {
    record.verificationGuid = row.verificationGuid;
  }
  if (row.verificationError) {
    record.verificationError = row.verificationError;
  }
  if (row.verifiedAt) {
    record.verifiedAt = row.verifiedAt.getTime();
  }
  if (row.archivedAt) {
    record.archivedAt = row.archivedAt.getTime();
  }

  return record;
}
