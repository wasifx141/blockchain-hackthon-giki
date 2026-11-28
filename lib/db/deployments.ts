/**
 * Server-only deployment CRUD helpers (Prisma).
 */

import { getDb } from "@/lib/db";
import {
  DeploymentStatus,
  ExplorerVerificationStatus,
  type Deployment,
  type Prisma,
} from "@/lib/generated/prisma";
import { mapDeploymentRow } from "@/lib/db/map-deployment";
import type {
  DeploymentRecord,
  ExplorerVerificationStatus as AppVerificationStatus,
} from "@/lib/deployments/types";
import type { Abi, CompilerSettings } from "@/lib/pipeline/types";
import { DeploymentsApiError } from "@/lib/db/errors";
import type { SimulationModel } from "@/lib/simulation/types";
import { normalizeSimulationModel } from "@/lib/simulation/parse";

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

/** Decimal bigint string (non-negative integer digits only). */
const DECIMAL_BIGINT_RE = /^(0|[1-9]\d*)$/;

export type CreateDeploymentInput = {
  /** Authenticated account that owns this registry row. */
  userId: string;
  /** On-chain deployer / owner address (metadata). */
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
  /** AI walkthrough model (validated before write). */
  simulation?: SimulationModel;
  /** Compiler settings from compile time (needed for explorer verify). */
  compiler?: CompilerSettings;
  /** Constructor arg strings used at wallet deploy. */
  constructorArgs?: string[];
  /** Prior deployment id when this deploy is a cross-chain conversion. */
  originalDeploymentId?: string;
  /** Receipt gasUsed as decimal bigint string. */
  gasUsed?: string;
  /** Receipt effectiveGasPrice (wei) as decimal bigint string. */
  effectiveGasPrice?: string;
  /** gasUsed * effectiveGasPrice (wei) as decimal bigint string. */
  feeWei?: string;
  /** Epoch ms or ISO string; defaults to now. */
  deployedAt?: number | string;
};

function normalizeOptionalDecimalBigInt(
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
  if (!DECIMAL_BIGINT_RE.test(trimmed)) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      `Invalid ${field}: expected a non-negative decimal integer string.`,
      400,
      { field },
    );
  }
  return trimmed;
}

export type ListDeploymentsInput = {
  userId: string;
  includeArchived?: boolean;
};

export type PatchDeploymentAction =
  | { action: "archive" }
  | { action: "unarchive" }
  | { action: "setStatus"; status: "active" | "paused" };

export type PatchDeploymentInput = PatchDeploymentAction & {
  /** Required ownership check — authenticated user id. */
  userId: string;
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

function assertUserId(userId: string): string {
  const trimmed = userId.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      "Invalid userId: expected a UUID.",
      400,
      { field: "userId" },
    );
  }
  return trimmed.toLowerCase();
}

export async function createDeployment(
  input: CreateDeploymentInput,
): Promise<DeploymentRecord> {
  const userId = assertUserId(input.userId);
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
  const gasUsed = normalizeOptionalDecimalBigInt(input.gasUsed, "gasUsed");
  const effectiveGasPrice = normalizeOptionalDecimalBigInt(
    input.effectiveGasPrice,
    "effectiveGasPrice",
  );
  const feeWei = normalizeOptionalDecimalBigInt(input.feeWei, "feeWei");
  const compiler = normalizeOptionalCompiler(input.compiler);
  const constructorArgs = normalizeOptionalConstructorArgs(
    input.constructorArgs,
  );
  const simulation = normalizeSimulationModel(input.simulation);

  const data: Prisma.DeploymentUncheckedCreateInput = {
    userId,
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
  if (simulation) {
    data.simulation = simulation as Prisma.InputJsonValue;
  }
  if (compiler) {
    data.compiler = compiler as Prisma.InputJsonValue;
  }
  if (constructorArgs) {
    data.constructorArgs = constructorArgs as Prisma.InputJsonValue;
  }
  if (originalDeploymentId) {
    data.originalDeploymentId = originalDeploymentId;
  }
  if (gasUsed) {
    data.gasUsed = gasUsed;
  }
  if (effectiveGasPrice) {
    data.effectiveGasPrice = effectiveGasPrice;
  }
  if (feeWei) {
    data.feeWei = feeWei;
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

    if (existing.userId !== userId) {
      throw new DeploymentsApiError(
        "FORBIDDEN",
        "A deployment with this chainId and contractAddress belongs to another user.",
        403,
      );
    }

    if (
      existing.txHash === txHash ||
      existing.walletAddress === walletAddress
    ) {
      // Backfill source / lineage / simulation / gas / verify meta on older rows.
      const patch: Prisma.DeploymentUpdateInput = {};
      if (source && !existing.source?.trim()) {
        patch.source = source;
      }
      if (originalDeploymentId && !existing.originalDeploymentId) {
        patch.originalDeploymentId = originalDeploymentId;
      }
      if (simulation && !normalizeSimulationModel(existing.simulation)) {
        patch.simulation = simulation as Prisma.InputJsonValue;
      }
      if (compiler && existing.compiler == null) {
        patch.compiler = compiler as Prisma.InputJsonValue;
      }
      if (constructorArgs && existing.constructorArgs == null) {
        patch.constructorArgs = constructorArgs as Prisma.InputJsonValue;
      }
      if (gasUsed && !existing.gasUsed) {
        patch.gasUsed = gasUsed;
      }
      if (effectiveGasPrice && !existing.effectiveGasPrice) {
        patch.effectiveGasPrice = effectiveGasPrice;
      }
      if (feeWei && !existing.feeWei) {
        patch.feeWei = feeWei;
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

function normalizeOptionalCompiler(
  value: CompilerSettings | undefined,
): CompilerSettings | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (
    typeof value.version !== "string" ||
    !value.version.trim() ||
    typeof value.evmVersion !== "string" ||
    !value.evmVersion.trim() ||
    !value.optimizer ||
    typeof value.optimizer.enabled !== "boolean" ||
    typeof value.optimizer.runs !== "number" ||
    !Number.isFinite(value.optimizer.runs)
  ) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      'Field "compiler" must include version, evmVersion, and optimizer { enabled, runs }.',
      400,
      { field: "compiler" },
    );
  }
  return {
    version: value.version.trim(),
    evmVersion: value.evmVersion.trim(),
    optimizer: {
      enabled: value.optimizer.enabled,
      runs: Math.trunc(value.optimizer.runs),
    },
  };
}

function normalizeOptionalConstructorArgs(
  value: string[] | undefined,
): string[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      'Field "constructorArgs" must be an array of strings.',
      400,
      { field: "constructorArgs" },
    );
  }
  return value;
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
  const userId = assertUserId(input.userId);
  const includeArchived = Boolean(input.includeArchived);

  const where: Prisma.DeploymentWhereInput = {
    userId,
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

function assertDeploymentId(id: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      "Invalid deployment id: expected a UUID.",
      400,
      { field: "id" },
    );
  }
  return trimmed.toLowerCase();
}

/** App-facing GET-by-id (validates UUID + user ownership). */
export async function getDeploymentRecord(
  id: string,
  userId: string,
): Promise<DeploymentRecord> {
  const deploymentId = assertDeploymentId(id);
  const ownerId = assertUserId(userId);
  const row = await getDeploymentById(deploymentId);
  if (!row || row.userId !== ownerId) {
    throw new DeploymentsApiError(
      "NOT_FOUND",
      "Deployment not found.",
      404,
    );
  }
  return rowToRecord(row);
}

/**
 * Internal lookup by id + owner (MCP / prep flows).
 * Prefer getDeploymentRecord from HTTP handlers.
 */
export async function getOwnedDeploymentRecord(
  id: string,
  userId: string,
): Promise<DeploymentRecord> {
  return getDeploymentRecord(id, userId);
}

export async function patchDeployment(
  id: string,
  input: PatchDeploymentInput,
): Promise<DeploymentRecord> {
  const userId = assertUserId(input.userId);
  const existing = await getDeploymentById(id);
  if (!existing || existing.userId !== userId) {
    throw new DeploymentsApiError(
      "NOT_FOUND",
      "Deployment not found.",
      404,
    );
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

export type DeleteDeploymentInput = {
  /** Required ownership check — authenticated user id. */
  userId: string;
};

/**
 * Hard-delete a deployment row from the AvaCore registry.
 * Does not touch the on-chain contract.
 */
export async function deleteDeployment(
  id: string,
  input: DeleteDeploymentInput,
): Promise<{ id: string }> {
  const userId = assertUserId(input.userId);
  const existing = await getDeploymentById(id);
  if (!existing || existing.userId !== userId) {
    throw new DeploymentsApiError(
      "NOT_FOUND",
      "Deployment not found.",
      404,
    );
  }

  const db = getDb();
  await db.deployment.delete({ where: { id } });
  return { id };
}

const PRISMA_VERIFICATION_STATUS: Record<
  AppVerificationStatus,
  ExplorerVerificationStatus
> = {
  unverified: ExplorerVerificationStatus.unverified,
  pending: ExplorerVerificationStatus.pending,
  verified: ExplorerVerificationStatus.verified,
  failed: ExplorerVerificationStatus.failed,
};

export type UpdateDeploymentVerificationInput = {
  userId: string;
  status: AppVerificationStatus;
  verified?: boolean;
  guid?: string | null;
  error?: string | null;
};

/**
 * Persist explorer verification progress / result for an owned deployment.
 */
export async function updateDeploymentVerification(
  id: string,
  input: UpdateDeploymentVerificationInput,
): Promise<DeploymentRecord> {
  const userId = assertUserId(input.userId);
  const deploymentId = assertDeploymentId(id);
  const existing = await getDeploymentById(deploymentId);
  if (!existing || existing.userId !== userId) {
    throw new DeploymentsApiError(
      "NOT_FOUND",
      "Deployment not found.",
      404,
    );
  }

  const data: Prisma.DeploymentUpdateInput = {
    verificationStatus: PRISMA_VERIFICATION_STATUS[input.status],
    verifiedAt: new Date(),
  };

  if (input.verified !== undefined) {
    data.verified = input.verified;
  } else if (input.status === "verified") {
    data.verified = true;
  } else if (input.status === "failed" || input.status === "unverified") {
    data.verified = false;
  }

  if (input.guid !== undefined) {
    data.verificationGuid = input.guid;
  }
  if (input.error !== undefined) {
    data.verificationError = input.error;
  } else if (input.status === "verified" || input.status === "pending") {
    data.verificationError = null;
  }

  const db = getDb();
  const row = await db.deployment.update({
    where: { id: deploymentId },
    data,
  });
  return rowToRecord(row);
}
