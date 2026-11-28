/**
 * Server-only ContractEvent CRUD helpers (Prisma).
 */

import { getDb } from "@/lib/db";
import { DeploymentsApiError } from "@/lib/db/errors";
import {
  DeploymentStatus,
  type Prisma,
} from "@/lib/generated/prisma";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value: string, field: string): string {
  const trimmed = value.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      `Invalid ${field}: expected a UUID.`,
      400,
      { field },
    );
  }
  return trimmed.toLowerCase();
}

export type ContractEventInsert = {
  deploymentId: string;
  eventName: string;
  args: Record<string, unknown>;
  txHash: string;
  blockNumber: string;
  logIndex: number;
  timestamp: Date;
  userAddress: string | null;
};

export type ContractEventListRow = {
  id: string;
  deploymentId: string;
  eventName: string;
  args: Record<string, unknown>;
  txHash: string;
  blockNumber: string;
  logIndex: number;
  timestamp: Date;
  userAddress: string | null;
  createdAt: Date;
  contractName: string;
  chainId: number;
  contractAddress: string;
};

export type ListContractEventsInput = {
  userId: string;
  deploymentId?: string;
  eventName?: string;
  /** Max rows (default 100, capped at 500). */
  limit?: number;
};

function asArgsRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

/**
 * List indexed events for deployments owned by `userId`.
 */
export async function listContractEventsForUser(
  input: ListContractEventsInput,
): Promise<ContractEventListRow[]> {
  const userId = assertUuid(input.userId, "userId");
  const limitRaw = input.limit ?? 100;
  const limit = Math.min(Math.max(1, Math.floor(limitRaw)), 500);

  const where: Prisma.ContractEventWhereInput = {
    deployment: { userId },
  };

  if (input.deploymentId) {
    where.deploymentId = assertUuid(input.deploymentId, "deploymentId");
  }
  if (input.eventName?.trim()) {
    where.eventName = input.eventName.trim();
  }

  const db = getDb();
  const rows = await db.contractEvent.findMany({
    where,
    include: {
      deployment: {
        select: {
          contractName: true,
          chainId: true,
          contractAddress: true,
        },
      },
    },
    orderBy: [{ timestamp: "desc" }, { logIndex: "desc" }],
    take: limit,
  });

  return rows.map((row) => ({
    id: row.id,
    deploymentId: row.deploymentId,
    eventName: row.eventName,
    args: asArgsRecord(row.args),
    txHash: row.txHash,
    blockNumber: row.blockNumber,
    logIndex: row.logIndex,
    timestamp: row.timestamp,
    userAddress: row.userAddress,
    createdAt: row.createdAt,
    contractName: row.deployment.contractName,
    chainId: row.deployment.chainId,
    contractAddress: row.deployment.contractAddress,
  }));
}

/**
 * Idempotent insert of decoded logs. Skips duplicates on
 * (deploymentId, txHash, logIndex).
 */
export async function upsertContractEvents(
  events: ContractEventInsert[],
): Promise<number> {
  if (events.length === 0) return 0;

  const db = getDb();
  const data: Prisma.ContractEventCreateManyInput[] = events.map((event) => ({
    id: crypto.randomUUID(),
    deploymentId: event.deploymentId,
    eventName: event.eventName,
    args: event.args as Prisma.InputJsonValue,
    txHash: event.txHash.toLowerCase(),
    blockNumber: event.blockNumber,
    logIndex: event.logIndex,
    timestamp: event.timestamp,
    userAddress: event.userAddress
      ? event.userAddress.toLowerCase()
      : null,
  }));

  const result = await db.contractEvent.createMany({
    data,
    skipDuplicates: true,
  });
  return result.count;
}

/** Persist the highest block successfully scanned for a deployment. */
export async function setDeploymentLastIndexedBlock(
  deploymentId: string,
  blockNumber: string,
): Promise<void> {
  const id = assertUuid(deploymentId, "deploymentId");
  if (!/^(0|[1-9]\d*)$/.test(blockNumber)) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      "Invalid blockNumber: expected a non-negative decimal integer string.",
      400,
      { field: "blockNumber" },
    );
  }

  const db = getDb();
  await db.deployment.update({
    where: { id },
    data: { lastIndexedBlock: blockNumber },
  });
}

/**
 * Load deployment fields needed by the indexer.
 * Does not enforce ownership — callers must check.
 */
export async function getDeploymentForIndexing(deploymentId: string): Promise<{
  id: string;
  userId: string;
  contractAddress: string;
  contractName: string;
  chainId: number;
  txHash: string;
  abi: unknown;
  lastIndexedBlock: string | null;
} | null> {
  const id = assertUuid(deploymentId, "deploymentId");
  const db = getDb();
  const row = await db.deployment.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      contractAddress: true,
      contractName: true,
      chainId: true,
      txHash: true,
      abi: true,
      lastIndexedBlock: true,
    },
  });
  return row;
}

/** Active (non-archived) deployment ids for a user — used by sync-all. */
export async function listActiveDeploymentIdsForUser(
  userId: string,
): Promise<string[]> {
  const ownerId = assertUuid(userId, "userId");
  const db = getDb();
  const rows = await db.deployment.findMany({
    where: {
      userId: ownerId,
      status: { not: DeploymentStatus.archived },
    },
    select: { id: true },
    orderBy: { deployedAt: "desc" },
  });
  return rows.map((row) => row.id);
}
