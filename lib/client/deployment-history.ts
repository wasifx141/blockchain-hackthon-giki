/**
 * Local deployment history (Phase 5 save → Phase 6 dashboard).
 * Persists verified deployments only — callers must not save before
 * receipt success + getCode + owner() checks pass.
 *
 * Storage key: chainpilot.deployments.v2 (auto-migrates from v1).
 */

import type { Abi } from "@/lib/pipeline/types";

export const DEPLOYMENT_HISTORY_STORAGE_KEY_V1 = "chainpilot.deployments.v1";
export const DEPLOYMENT_HISTORY_STORAGE_KEY = "chainpilot.deployments.v2";

export type DeploymentRecord = {
  address: string;
  txHash: string;
  chainId: number;
  contractName: string;
  abi: Abi;
  summary?: string;
  timestamp: number;
  /**
   * Wallet that owned the contract at verify time.
   * Optional only for legacy v1 rows; new saves always set it.
   */
  ownerAddress?: string;
  /** Local hide timestamp — does not affect on-chain state. */
  archivedAt?: number;
};

export type ListDeploymentsOptions = {
  /** If set, only rows whose ownerAddress matches (case-insensitive). */
  owner?: string;
  /**
   * When false (default), omit archived rows.
   * When true, include both active and archived.
   */
  includeArchived?: boolean;
  /**
   * When true, return only archived rows (implies includeArchived).
   */
  archivedOnly?: boolean;
};

function canUseLocalStorage(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage != null;
  } catch {
    return false;
  }
}

function isAbi(value: unknown): value is Abi {
  return Array.isArray(value);
}

function sameDeployment(
  a: Pick<DeploymentRecord, "chainId" | "address">,
  b: Pick<DeploymentRecord, "chainId" | "address">,
): boolean {
  return (
    a.chainId === b.chainId &&
    a.address.toLowerCase() === b.address.toLowerCase()
  );
}

function normalizeAddress(value: string): string | undefined {
  const trimmed = value.trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Normalize a raw JSON row (v1 or v2) into DeploymentRecord.
 */
export function normalizeRecord(value: unknown): DeploymentRecord | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.address !== "string" ||
    typeof row.txHash !== "string" ||
    typeof row.chainId !== "number" ||
    typeof row.contractName !== "string" ||
    typeof row.timestamp !== "number" ||
    !isAbi(row.abi)
  ) {
    return null;
  }

  const address = normalizeAddress(row.address);
  if (!address) {
    return null;
  }

  const record: DeploymentRecord = {
    address,
    txHash: row.txHash,
    chainId: row.chainId,
    contractName: row.contractName,
    abi: row.abi,
    timestamp: row.timestamp,
  };

  if (typeof row.summary === "string" && row.summary.trim()) {
    record.summary = row.summary.trim();
  }

  if (typeof row.ownerAddress === "string") {
    const owner = normalizeAddress(row.ownerAddress);
    if (owner) {
      record.ownerAddress = owner;
    }
  }

  if (typeof row.archivedAt === "number" && Number.isFinite(row.archivedAt)) {
    record.archivedAt = row.archivedAt;
  }

  return record;
}

function readRawArray(key: string): unknown[] {
  if (!canUseLocalStorage()) {
    return [];
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRecords(records: DeploymentRecord[]): void {
  if (!canUseLocalStorage()) {
    return;
  }
  try {
    localStorage.setItem(
      DEPLOYMENT_HISTORY_STORAGE_KEY,
      JSON.stringify(records),
    );
  } catch {
    // Quota / private mode — caller still has the in-memory record.
  }
}

/**
 * Load v2 records, migrating from v1 once if needed.
 */
function loadAllRecords(): DeploymentRecord[] {
  if (!canUseLocalStorage()) {
    return [];
  }

  const v2Raw = readRawArray(DEPLOYMENT_HISTORY_STORAGE_KEY);
  let records = v2Raw
    .map(normalizeRecord)
    .filter((r): r is DeploymentRecord => r !== null);

  if (records.length === 0) {
    const v1Raw = readRawArray(DEPLOYMENT_HISTORY_STORAGE_KEY_V1);
    if (v1Raw.length > 0) {
      records = v1Raw
        .map(normalizeRecord)
        .filter((r): r is DeploymentRecord => r !== null);
      if (records.length > 0) {
        writeRecords(records);
        try {
          localStorage.removeItem(DEPLOYMENT_HISTORY_STORAGE_KEY_V1);
        } catch {
          // ignore
        }
      }
    }
  }

  return records.sort((a, b) => b.timestamp - a.timestamp);
}

function matchesOwner(record: DeploymentRecord, owner: string): boolean {
  if (!record.ownerAddress) {
    // Legacy v1 rows without owner are hidden from owner-filtered lists.
    return false;
  }
  return record.ownerAddress.toLowerCase() === owner.trim().toLowerCase();
}

/**
 * List saved deployments (newest first).
 */
export function listDeployments(
  options: ListDeploymentsOptions = {},
): DeploymentRecord[] {
  const {
    owner,
    includeArchived = false,
    archivedOnly = false,
  } = options;

  let records = loadAllRecords();

  if (owner) {
    records = records.filter((row) => matchesOwner(row, owner));
  }

  if (archivedOnly) {
    records = records.filter((row) => row.archivedAt !== undefined);
  } else if (!includeArchived) {
    records = records.filter((row) => row.archivedAt === undefined);
  }

  return records;
}

/**
 * Persist a verified deployment. Prepends and dedupes by chainId+address.
 * Preserves archivedAt if re-saving the same address.
 */
export function saveDeployment(
  input: Omit<DeploymentRecord, "timestamp" | "archivedAt"> & {
    timestamp?: number;
    archivedAt?: number;
  },
): DeploymentRecord {
  const address = normalizeAddress(input.address);
  if (!address) {
    throw new Error("saveDeployment: invalid contract address");
  }

  const ownerAddress =
    typeof input.ownerAddress === "string"
      ? normalizeAddress(input.ownerAddress)
      : undefined;

  const record: DeploymentRecord = {
    address,
    txHash: input.txHash,
    chainId: input.chainId,
    contractName: input.contractName,
    abi: input.abi,
    timestamp: input.timestamp ?? Date.now(),
  };

  if (input.summary?.trim()) {
    record.summary = input.summary.trim();
  }
  if (ownerAddress) {
    record.ownerAddress = ownerAddress;
  }
  if (typeof input.archivedAt === "number") {
    record.archivedAt = input.archivedAt;
  }

  const existing = loadAllRecords();
  const next = [
    record,
    ...existing.filter((row) => !sameDeployment(row, record)),
  ];
  writeRecords(next);
  return record;
}

export type DeploymentUpdatePatch = {
  summary?: string;
  ownerAddress?: string | null;
  archivedAt?: number | null;
  contractName?: string;
  abi?: Abi;
  txHash?: string;
};

/**
 * Patch fields on an existing deployment (by chainId + address).
 * Pass `archivedAt: null` or `ownerAddress: null` to clear those fields.
 */
export function updateDeployment(
  chainId: number,
  address: string,
  patch: DeploymentUpdatePatch,
): DeploymentRecord | undefined {
  const existing = loadAllRecords();
  const index = existing.findIndex((row) =>
    sameDeployment(row, { chainId, address }),
  );
  if (index < 0) {
    return undefined;
  }

  const current = existing[index];
  const updated: DeploymentRecord = { ...current };

  if (patch.summary !== undefined) {
    const trimmed = patch.summary.trim();
    if (trimmed) {
      updated.summary = trimmed;
    } else {
      delete updated.summary;
    }
  }
  if (patch.contractName !== undefined) {
    updated.contractName = patch.contractName;
  }
  if (patch.txHash !== undefined) {
    updated.txHash = patch.txHash;
  }
  if (patch.abi !== undefined) {
    updated.abi = patch.abi;
  }
  if (patch.ownerAddress !== undefined) {
    if (patch.ownerAddress === null) {
      delete updated.ownerAddress;
    } else {
      const owner = normalizeAddress(patch.ownerAddress);
      if (owner) {
        updated.ownerAddress = owner;
      }
    }
  }
  if (patch.archivedAt !== undefined) {
    if (patch.archivedAt === null) {
      delete updated.archivedAt;
    } else {
      updated.archivedAt = patch.archivedAt;
    }
  }

  const next = [...existing];
  next[index] = updated;
  writeRecords(next);
  return updated;
}

/**
 * Soft-archive: hide from default dashboard lists. On-chain state unchanged.
 */
export function archiveDeployment(
  chainId: number,
  address: string,
  archivedAt = Date.now(),
): DeploymentRecord | undefined {
  return updateDeployment(chainId, address, { archivedAt });
}

/**
 * Clear local archive flag so the deployment shows in the default list again.
 */
export function unarchiveDeployment(
  chainId: number,
  address: string,
): DeploymentRecord | undefined {
  const existing = loadAllRecords();
  const index = existing.findIndex((row) =>
    sameDeployment(row, { chainId, address }),
  );
  if (index < 0) {
    return undefined;
  }
  const updated: DeploymentRecord = { ...existing[index] };
  delete updated.archivedAt;
  const next = [...existing];
  next[index] = updated;
  writeRecords(next);
  return updated;
}

export function clearDeployments(): void {
  if (!canUseLocalStorage()) {
    return;
  }
  try {
    localStorage.removeItem(DEPLOYMENT_HISTORY_STORAGE_KEY);
    localStorage.removeItem(DEPLOYMENT_HISTORY_STORAGE_KEY_V1);
  } catch {
    // ignore
  }
}

export function getDeployment(
  chainId: number,
  address: string,
): DeploymentRecord | undefined {
  return loadAllRecords().find((row) =>
    sameDeployment(row, { chainId, address }),
  );
}

/** True when the record has been soft-archived locally. */
export function isArchived(record: DeploymentRecord): boolean {
  return record.archivedAt !== undefined;
}
