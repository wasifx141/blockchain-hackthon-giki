/**
 * Server-only deployment CRUD helpers (Prisma).
 */

import { getDb } from "@/lib/db";
import {
  DeploymentStatus,
  type Deployment,
  type Prisma,
} from "@/lib/generated/prisma";
import { mapDeploymentRow } from "@/lib/db/map-deployment";
import type { DeploymentRecord } from "@/lib/deployments/types";
import type { Abi } from "@/lib/pipeline/types";
import { DeploymentsApiError } from "@/lib/db/errors";

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeAddress(value: string, field: string): string {
  const trimmed = value.trim();
  if (!ADDRESS_RE.test(trimmed)) {
    throw new DeploymentsApiError(
      "INVALID_ADDRESS",
      `Invalid ${field}: expected 0x-prefixed 40-byte hex address.`,
      400,
      { field },
    );
  }
  return trimmed.toLowerCase();
}

export function normalizeTxHash(value: string): string {
  const trimmed = value.trim();
  if (!TX_HASH_RE.test(trimmed)) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      "Invalid txHash: expected 0x-prefixed 32-byte hex.",
      400,
      { field: "txHash" },
    );
  }
  return trimmed.toLowerCase();
}

export type CreateDeploymentInput = {
  walletAddress: string;
  contractAddress: string;
  contractName: string;
  chainId: number;
  txHash: string;
  abi: Abi;
  bytecode?: string;
  /** Full Solidity used at deploy (needed for cross-chain conversion). */
  source?: string;
  summary?: string;
  /** Prior deployment id when this deploy is a cross-chain conversion. */
  originalDeploymentId?: string;
  /** Epoch ms or ISO string; defaults to now. */
  deployedAt?: number | string;
};

export type ListDeploymentsInput = {
  walletAddress: string;
  includeArchived?: boolean;
};

export type PatchDeploymentAction =
  | { action: "archive" }
  | { action: "unarchive" }
  | { action: "setStatus"; status: "active" | "paused" };

export type PatchDeploymentInput = PatchDeploymentAction & {
  /** Optional ownership check (case-insensitive). */
  walletAddress?: string;
};

function toDeployedAt(value: number | string | undefined): Date {
  if (value === undefined) {
    return new Date();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value);
  }
  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  throw new DeploymentsApiError(
    "INVALID_BODY",
    'Field "deployedAt" must be a finite epoch ms or ISO date string.',
    400,
    { field: "deployedAt" },
  );
}

function rowToRecord(row: Deployment): DeploymentRecord {
  return mapDeploymentRow(row);
}

export async function createDeployment(
  input: CreateDeploymentInput,
): Promise<DeploymentRecord> {
  const walletAddress = normalizeAddress(input.walletAddress, "walletAddress");
  const contractAddress = normalizeAddress(
    input.contractAddress,
    "contractAddress",
  );
  const contractName = input.contractName.trim();
  if (!contractName) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      'Field "contractName" must be a non-empty string.',
      400,
      { field: "contractName" },
    );
  }
  if (!Number.isInteger(input.chainId) || input.chainId <= 0) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      'Field "chainId" must be a positive integer.',
      400,
      { field: "chainId" },
    );
  }
  if (!Array.isArray(input.abi)) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      'Field "abi" must be a JSON array.',
      400,
      { field: "abi" },
    );
  }

  const txHash = normalizeTxHash(input.txHash);
  const deployedAt = toDeployedAt(input.deployedAt);
  const source =
    typeof input.source === "string" && input.source.trim()
      ? input.source
      : undefined;
  const originalDeploymentId = normalizeOptionalUuid(
    input.originalDeploymentId,
    "originalDeploymentId",
  );

  const data: Prisma.DeploymentCreateInput = {
    walletAddress,
    contractAddress,
    contractName,
    chainId: input.chainId,
    txHash,
    abi: input.abi as Prisma.InputJsonValue,
    deployedAt,
    status: DeploymentStatus.active,
  };

  if (typeof input.bytecode === "string" && input.bytecode.trim()) {
    data.bytecode = input.bytecode.trim();
  }
  if (source) {
    data.source = source;
  }
  if (typeof input.summary === "string" && input.summary.trim()) {
    data.summary = input.summary.trim();
  }
  if (originalDeploymentId) {
    data.originalDeploymentId = originalDeploymentId;
  }

  const db = getDb();

  try {
    const row = await db.deployment.create({ data });
    return rowToRecord(row);
  } catch (error) {
    // Neon adapter may surface unique violations as Postgres 23505 (not P2002).
    if (!isUniqueViolation(error)) {
      throw error;
    }

    // Idempotent save: returning to /deploy remounts with the same confirmed
    // wagmi tx and would otherwise POST a duplicate.
    const existing = await db.deployment.findUnique({
      where: {
        chainId_contractAddress: {
          chainId: input.chainId,
          contractAddress,
        },
      },
    });

    if (!existing) {
      throw error;
    }

    if (
      existing.txHash === txHash ||
      existing.walletAddress === walletAddress
    ) {
      // Backfill source / lineage on older rows when re-saving the same deploy.
      const patch: Prisma.DeploymentUpdateInput = {};
      if (source && !existing.source?.trim()) {
        patch.source = source;
      }
      if (originalDeploymentId && !existing.originalDeploymentId) {
        patch.originalDeploymentId = originalDeploymentId;
      }
      if (Object.keys(patch).length > 0) {
        const updated = await db.deployment.update({
          where: { id: existing.id },
          data: patch,
        });
        return rowToRecord(updated);
      }
      return rowToRecord(existing);
    }

    throw new DeploymentsApiError(
      "CONFLICT",
      "A different deployment already exists for this chainId and contractAddress.",
      409,
    );
  }
}

function normalizeOptionalUuid(
  value: string | undefined,
  field: string,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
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

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const err = error as { code?: string; meta?: unknown };
  if (err.code === "P2002" || err.code === "23505") {
    return true;
  }
  // Some drivers nest the pg code.
  const cause = (error as { cause?: { code?: string } }).cause;
  return cause?.code === "23505";
}

export async function listDeployments(
  input: ListDeploymentsInput,
): Promise<DeploymentRecord[]> {
  const walletAddress = normalizeAddress(input.walletAddress, "walletAddress");
  const includeArchived = Boolean(input.includeArchived);

  const where: Prisma.DeploymentWhereInput = {
    walletAddress,
  };
  if (!includeArchived) {
    where.status = { not: DeploymentStatus.archived };
  }

  const db = getDb();
  const rows = await db.deployment.findMany({
    where,
    orderBy: { deployedAt: "desc" },
  });
  return rows.map(rowToRecord);
}

export async function getDeploymentById(
  id: string,
): Promise<Deployment | null> {
  const db = getDb();
  return db.deployment.findUnique({ where: { id } });
}

export async function patchDeployment(
  id: string,
  input: PatchDeploymentInput,
): Promise<DeploymentRecord> {
  const existing = await getDeploymentById(id);
  if (!existing) {
    throw new DeploymentsApiError(
      "NOT_FOUND",
      "Deployment not found.",
      404,
    );
  }

  if (input.walletAddress) {
    const wallet = normalizeAddress(input.walletAddress, "walletAddress");
    if (existing.walletAddress !== wallet) {
      throw new DeploymentsApiError(
        "FORBIDDEN",
        "Wallet does not own this deployment.",
        403,
      );
    }
  }

  let data: Prisma.DeploymentUpdateInput;

  switch (input.action) {
    case "archive":
      data = {
        status: DeploymentStatus.archived,
        archivedAt: new Date(),
      };
      break;
    case "unarchive":
      data = {
        status: DeploymentStatus.active,
        archivedAt: null,
      };
      break;
    case "setStatus": {
      if (input.status !== "active" && input.status !== "paused") {
        throw new DeploymentsApiError(
          "INVALID_BODY",
          'setStatus requires status "active" or "paused".',
          400,
          { field: "status" },
        );
      }
      if (existing.status === DeploymentStatus.archived) {
        throw new DeploymentsApiError(
          "INVALID_BODY",
          "Cannot setStatus on an archived deployment. Unarchive first.",
          400,
        );
      }
      data = {
        status: input.status,
        archivedAt: null,
      };
      break;
    }
    default:
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'action must be "archive", "unarchive", or "setStatus".',
        400,
        { field: "action" },
      );
  }

  const db = getDb();
  const row = await db.deployment.update({
    where: { id },
    data,
  });
  return rowToRecord(row);
}
