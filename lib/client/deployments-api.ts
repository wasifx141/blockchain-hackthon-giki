/**
 * Client helpers for /api/deployments (Phase 7).
 */

import type { Abi, CompilerSettings } from "@/lib/pipeline/types";
import {
  isDeploymentStatus,
  isExplorerVerificationStatus,
  type DeploymentRecord,
} from "@/lib/deployments/types";
import type { SimulationModel } from "@/lib/simulation/types";
import { normalizeSimulationModel } from "@/lib/simulation/parse";

export type DeploymentsApiErrorCode =
  | "INVALID_BODY"
  | "INVALID_ADDRESS"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "CONFLICT"
  | "DATABASE_UNAVAILABLE"
  | "INTERNAL_ERROR"
  | "NETWORK_ERROR";

export type DeploymentsApiErrorBody = {
  success: false;
  code: DeploymentsApiErrorCode | string;
  message: string;
  details?: Record<string, unknown>;
};

export type CreateDeploymentRequest = {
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
  simulation?: SimulationModel;
  /** Compiler settings from compile time (needed for explorer verify). */
  compiler?: CompilerSettings;
  /** Constructor arg strings used at wallet deploy. */
  constructorArgs?: string[];
  originalDeploymentId?: string;
  /** Receipt gasUsed as decimal bigint string. */
  gasUsed?: string;
  /** Receipt effectiveGasPrice (wei) as decimal bigint string. */
  effectiveGasPrice?: string;
  /** gasUsed * effectiveGasPrice (wei) as decimal bigint string. */
  feeWei?: string;
  deployedAt?: number;
};

export type CreateDeploymentSuccess = {
  success: true;
  deployment: DeploymentRecord;
};

export type CreateDeploymentResult =
  | CreateDeploymentSuccess
  | DeploymentsApiErrorBody;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function isAbi(value: unknown): value is Abi {
  return Array.isArray(value);
}

/**
 * Normalize API JSON into DeploymentRecord (defensive).
 */
export function parseDeploymentRecord(
  value: unknown,
): DeploymentRecord | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    typeof value.id !== "string" ||
    typeof value.address !== "string" ||
    typeof value.txHash !== "string" ||
    typeof value.chainId !== "number" ||
    typeof value.contractName !== "string" ||
    typeof value.ownerAddress !== "string" ||
    typeof value.timestamp !== "number" ||
    typeof value.createdAt !== "number" ||
    typeof value.updatedAt !== "number" ||
    !isDeploymentStatus(value.status) ||
    !isAbi(value.abi)
  ) {
    return null;
  }

  const verificationStatus = isExplorerVerificationStatus(
    value.verificationStatus,
  )
    ? value.verificationStatus
    : "unverified";

  const record: DeploymentRecord = {
    id: value.id,
    address: value.address,
    txHash: value.txHash,
    chainId: value.chainId,
    contractName: value.contractName,
    abi: value.abi,
    ownerAddress: value.ownerAddress,
    status: value.status,
    verified: value.verified === true,
    verificationStatus,
    timestamp: value.timestamp,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };

  if (typeof value.bytecode === "string" && value.bytecode) {
    record.bytecode = value.bytecode;
  }
  if (typeof value.source === "string" && value.source.trim()) {
    record.source = value.source;
  }
  if (typeof value.summary === "string" && value.summary) {
    record.summary = value.summary;
  }
  const simulation = normalizeSimulationModel(value.simulation);
  if (simulation) {
    record.simulation = simulation;
  }
  const compiler = parseCompilerSettings(value.compiler);
  if (compiler) {
    record.compiler = compiler;
  }
  if (
    Array.isArray(value.constructorArgs) &&
    value.constructorArgs.every((item) => typeof item === "string")
  ) {
    record.constructorArgs = value.constructorArgs as string[];
  }
  if (
    typeof value.originalDeploymentId === "string" &&
    value.originalDeploymentId
  ) {
    record.originalDeploymentId = value.originalDeploymentId;
  }
  if (typeof value.gasUsed === "string" && value.gasUsed) {
    record.gasUsed = value.gasUsed;
  }
  if (
    typeof value.effectiveGasPrice === "string" &&
    value.effectiveGasPrice
  ) {
    record.effectiveGasPrice = value.effectiveGasPrice;
  }
  if (typeof value.feeWei === "string" && value.feeWei) {
    record.feeWei = value.feeWei;
  }
  if (typeof value.verificationGuid === "string" && value.verificationGuid) {
    record.verificationGuid = value.verificationGuid;
  }
  if (typeof value.verificationError === "string" && value.verificationError) {
    record.verificationError = value.verificationError;
  }
  if (typeof value.verifiedAt === "number") {
    record.verifiedAt = value.verifiedAt;
  }
  if (typeof value.archivedAt === "number") {
    record.archivedAt = value.archivedAt;
  }

  return record;
}

function parseCompilerSettings(value: unknown): CompilerSettings | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const optimizer = value.optimizer;
  if (
    typeof value.version !== "string" ||
    typeof value.evmVersion !== "string" ||
    !isRecord(optimizer) ||
    typeof optimizer.enabled !== "boolean" ||
    typeof optimizer.runs !== "number"
  ) {
    return undefined;
  }
  return {
    version: value.version,
    evmVersion: value.evmVersion,
    optimizer: { enabled: optimizer.enabled, runs: optimizer.runs },
  };
}

function parseErrorBody(data: unknown): DeploymentsApiErrorBody {
  if (isRecord(data) && data.success === false && typeof data.message === "string") {
    return {
      success: false,
      code: typeof data.code === "string" ? data.code : "INTERNAL_ERROR",
      message: data.message,
      ...(isRecord(data.details) ? { details: data.details } : {}),
    };
  }
  return {
    success: false,
    code: "INTERNAL_ERROR",
    message: "Unexpected response from deployments API.",
  };
}

export type GetDeploymentSuccess = {
  success: true;
  deployment: DeploymentRecord;
};

export type GetDeploymentResult = GetDeploymentSuccess | DeploymentsApiErrorBody;

/**
 * GET /api/deployments/[id]
 */
export async function fetchDeploymentById(
  id: string,
  init?: { signal?: AbortSignal },
): Promise<GetDeploymentResult> {
  let response: Response;
  try {
    response = await fetch(`/api/deployments/${encodeURIComponent(id)}`, {
      method: "GET",
      signal: init?.signal,
      credentials: "same-origin",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    return {
      success: false,
      code: "NETWORK_ERROR",
      message:
        error instanceof Error
          ? error.message
          : "Network error while loading deployment.",
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Deployments API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!response.ok) {
    return parseErrorBody(data);
  }

  if (!isRecord(data) || data.success !== true) {
    return parseErrorBody(data);
  }

  const deployment = parseDeploymentRecord(data.deployment);
  if (!deployment) {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: "Deployments API returned an invalid deployment payload.",
    };
  }

  return { success: true, deployment };
}

/**
 * POST /api/deployments — persist a verified deployment.
 * Success UI must only proceed when this returns success: true.
 */
export async function postDeployment(
  body: CreateDeploymentRequest,
  init?: { signal?: AbortSignal },
): Promise<CreateDeploymentResult> {
  let response: Response;
  try {
    response = await fetch("/api/deployments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: init?.signal,
      credentials: "same-origin",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    return {
      success: false,
      code: "NETWORK_ERROR",
      message:
        error instanceof Error
          ? error.message
          : "Network error while saving deployment.",
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Deployments API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!response.ok) {
    return parseErrorBody(data);
  }

  if (!isRecord(data) || data.success !== true) {
    return parseErrorBody(data);
  }

  const deployment = parseDeploymentRecord(data.deployment);
  if (!deployment) {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: "Deployments API returned an invalid deployment payload.",
    };
  }

  return { success: true, deployment };
}

export type ListDeploymentsSuccess = {
  success: true;
  deployments: DeploymentRecord[];
};

export type ListDeploymentsResult =
  | ListDeploymentsSuccess
  | DeploymentsApiErrorBody;

/**
 * GET /api/deployments?includeArchived=
 * Scoped to the signed-in user via session cookie.
 */
export async function fetchDeployments(
  params?: { includeArchived?: boolean },
  init?: { signal?: AbortSignal },
): Promise<ListDeploymentsResult> {
  const search = new URLSearchParams();
  if (params?.includeArchived) {
    search.set("includeArchived", "true");
  }
  const qs = search.toString();

  let response: Response;
  try {
    response = await fetch(
      qs ? `/api/deployments?${qs}` : "/api/deployments",
      {
        method: "GET",
        signal: init?.signal,
        credentials: "same-origin",
      },
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    return {
      success: false,
      code: "NETWORK_ERROR",
      message:
        error instanceof Error
          ? error.message
          : "Network error while loading deployments.",
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Deployments API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!response.ok) {
    return parseErrorBody(data);
  }

  if (!isRecord(data) || data.success !== true || !Array.isArray(data.deployments)) {
    return parseErrorBody(data);
  }

  const deployments: DeploymentRecord[] = [];
  for (const row of data.deployments) {
    const parsed = parseDeploymentRecord(row);
    if (parsed) {
      deployments.push(parsed);
    }
  }

  return { success: true, deployments };
}

export type PatchDeploymentRequest =
  | { action: "archive" }
  | { action: "unarchive" }
  | {
      action: "setStatus";
      status: "active" | "paused";
    };

export type PatchDeploymentSuccess = {
  success: true;
  deployment: DeploymentRecord;
};

export type PatchDeploymentResult =
  | PatchDeploymentSuccess
  | DeploymentsApiErrorBody;

/**
 * PATCH /api/deployments/[id]
 */
export async function patchDeploymentApi(
  id: string,
  body: PatchDeploymentRequest,
  init?: { signal?: AbortSignal },
): Promise<PatchDeploymentResult> {
  let response: Response;
  try {
    response = await fetch(`/api/deployments/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: init?.signal,
      credentials: "same-origin",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    return {
      success: false,
      code: "NETWORK_ERROR",
      message:
        error instanceof Error
          ? error.message
          : "Network error while updating deployment.",
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Deployments API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!response.ok) {
    return parseErrorBody(data);
  }

  if (!isRecord(data) || data.success !== true) {
    return parseErrorBody(data);
  }

  const deployment = parseDeploymentRecord(data.deployment);
  if (!deployment) {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: "Deployments API returned an invalid deployment payload.",
    };
  }

  return { success: true, deployment };
}

export type DeleteDeploymentSuccess = {
  success: true;
  id: string;
};

export type DeleteDeploymentResult =
  | DeleteDeploymentSuccess
  | DeploymentsApiErrorBody;

/**
 * DELETE /api/deployments/[id] — remove from AvaCore registry only.
 */
export async function deleteDeploymentApi(
  id: string,
  init?: { signal?: AbortSignal },
): Promise<DeleteDeploymentResult> {
  let response: Response;
  try {
    response = await fetch(`/api/deployments/${encodeURIComponent(id)}`, {
      method: "DELETE",
      signal: init?.signal,
      credentials: "same-origin",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    return {
      success: false,
      code: "NETWORK_ERROR",
      message:
        error instanceof Error
          ? error.message
          : "Network error while deleting deployment.",
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Deployments API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!response.ok) {
    return parseErrorBody(data);
  }

  if (!isRecord(data) || data.success !== true) {
    return parseErrorBody(data);
  }

  const deletedId = typeof data.id === "string" ? data.id : id;
  return { success: true, id: deletedId };
}
