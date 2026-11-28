/**
 * Index on-chain contract events into ContractEvent rows.
 * Server-only — resilient to unknown events and RPC errors.
 */

import type { Abi, AbiEvent, Address, Hex, Log } from "viem";

import { createActivityPublicClient } from "@/lib/activity/public-client";
import { extractUserAddress } from "@/lib/activity/format-event";
import type { IndexDeploymentResult } from "@/lib/activity/types";
import {
  getDeploymentForIndexing,
  listActiveDeploymentIdsForUser,
  setDeploymentLastIndexedBlock,
  upsertContractEvents,
  type ContractEventInsert,
} from "@/lib/db/contract-events";
import { DeploymentsApiError } from "@/lib/db/errors";

const DEFAULT_CHUNK_SIZE = 5_000;
const MAX_CHUNK_SIZE = 20_000;
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/;

type DecodedContractLog = Log & {
  eventName?: string;
  args?: readonly unknown[] | Record<string, unknown>;
};

function readChunkSize(): number {
  const raw = process.env.ACTIVITY_INDEX_CHUNK_SIZE?.trim();
  if (!raw) return DEFAULT_CHUNK_SIZE;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 100) return DEFAULT_CHUNK_SIZE;
  return Math.min(Math.floor(n), MAX_CHUNK_SIZE);
}

function asAbi(value: unknown): Abi {
  if (!Array.isArray(value)) return [];
  return value as Abi;
}

/** Keep only well-formed ABI event items. */
export function extractAbiEvents(abi: Abi): AbiEvent[] {
  const out: AbiEvent[] = [];
  for (const item of abi) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as Record<string, unknown>;
    if (candidate.type !== "event") continue;
    if (typeof candidate.name !== "string" || !candidate.name.trim()) continue;
    if (!Array.isArray(candidate.inputs)) continue;
    out.push(item as AbiEvent);
  }
  return out;
}

function serializeJsonValue(value: unknown): unknown {
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (Array.isArray(value)) {
    return value.map(serializeJsonValue);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(
      value as Record<string, unknown>,
    )) {
      // Skip viem's numeric index duplicates on decoded args objects.
      if (/^\d+$/.test(key)) continue;
      out[key] = serializeJsonValue(nested);
    }
    return out;
  }
  return value;
}

function serializeArgs(
  args: readonly unknown[] | Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!args) return {};
  if (Array.isArray(args)) {
    return { values: args.map(serializeJsonValue) };
  }
  const serialized = serializeJsonValue(args);
  if (serialized && typeof serialized === "object" && !Array.isArray(serialized)) {
    return serialized as Record<string, unknown>;
  }
  return {};
}

function emptyResult(
  deploymentId: string,
  errors: string[] = [],
): IndexDeploymentResult {
  return {
    deploymentId,
    indexed: 0,
    fromBlock: null,
    toBlock: null,
    lastIndexedBlock: null,
    errors,
  };
}

async function resolveFromBlock(input: {
  client: NonNullable<ReturnType<typeof createActivityPublicClient>>;
  lastIndexedBlock: string | null;
  txHash: string;
  latestBlock: bigint;
}): Promise<{ fromBlock: bigint; errors: string[] }> {
  const errors: string[] = [];

  if (input.lastIndexedBlock && /^(0|[1-9]\d*)$/.test(input.lastIndexedBlock)) {
    const next = BigInt(input.lastIndexedBlock) + BigInt(1);
    return { fromBlock: next, errors };
  }

  if (TX_HASH_RE.test(input.txHash)) {
    try {
      const receipt = await input.client.getTransactionReceipt({
        hash: input.txHash as Hex,
      });
      if (receipt?.blockNumber !== undefined && receipt.blockNumber !== null) {
        return { fromBlock: receipt.blockNumber, errors };
      }
    } catch (error) {
      errors.push(
        `Could not load deploy receipt: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
    }
  }

  // Fallback: scan a recent window so first sync still finds recent activity.
  const chunk = BigInt(readChunkSize());
  const from =
    input.latestBlock > chunk
      ? input.latestBlock - chunk + BigInt(1)
      : BigInt(0);
  errors.push(
    "Deploy receipt unavailable; scanning a recent block window instead.",
  );
  return { fromBlock: from, errors };
}

async function resolveBlockTimestamps(
  client: NonNullable<ReturnType<typeof createActivityPublicClient>>,
  blockNumbers: bigint[],
  errors: string[],
): Promise<Map<string, Date>> {
  const unique = [...new Set(blockNumbers.map((b) => b.toString()))];
  const map = new Map<string, Date>();

  // Small concurrency to avoid hammering public RPCs.
  const concurrency = 4;
  for (let i = 0; i < unique.length; i += concurrency) {
    const slice = unique.slice(i, i + concurrency);
    const results = await Promise.all(
      slice.map(async (blockKey) => {
        try {
          const block = await client.getBlock({
            blockNumber: BigInt(blockKey),
          });
          const ts = Number(block.timestamp) * 1000;
          return {
            blockKey,
            date: new Date(ts),
            error: null as string | null,
          };
        } catch (error) {
          return {
            blockKey,
            date: null as Date | null,
            error:
              error instanceof Error ? error.message : "unknown block error",
          };
        }
      }),
    );

    for (const result of results) {
      if (result.date) {
        map.set(result.blockKey, result.date);
      } else if (result.error) {
        errors.push(`Block ${result.blockKey}: ${result.error}`);
      }
    }
  }

  return map;
}

function logToInsert(
  deploymentId: string,
  log: DecodedContractLog,
  timestamp: Date,
): ContractEventInsert | null {
  if (!log.transactionHash || log.logIndex === null || log.logIndex === undefined) {
    return null;
  }
  if (log.blockNumber === null || log.blockNumber === undefined) {
    return null;
  }
  const eventName =
    typeof log.eventName === "string" && log.eventName.trim()
      ? log.eventName.trim()
      : null;
  if (!eventName) return null;

  const args = serializeArgs(log.args);
  return {
    deploymentId,
    eventName,
    args,
    txHash: log.transactionHash,
    blockNumber: log.blockNumber.toString(),
    logIndex: Number(log.logIndex),
    timestamp,
    userAddress: extractUserAddress(args),
  };
}

/**
 * Index events for a single deployment (no ownership check).
 * Safe to fire-and-forget after a successful create.
 */
export async function indexDeploymentEvents(
  deploymentId: string,
): Promise<IndexDeploymentResult> {
  const deployment = await getDeploymentForIndexing(deploymentId);
  if (!deployment) {
    return emptyResult(deploymentId, ["Deployment not found."]);
  }

  if (!ADDRESS_RE.test(deployment.contractAddress)) {
    return emptyResult(deploymentId, ["Invalid contract address on deployment."]);
  }

  const client = createActivityPublicClient(deployment.chainId);
  if (!client) {
    return emptyResult(deploymentId, [
      `Unsupported chain ${deployment.chainId} for indexing.`,
    ]);
  }

  const abiEvents = extractAbiEvents(asAbi(deployment.abi));
  if (abiEvents.length === 0) {
    return emptyResult(deploymentId, [
      "Deployment ABI has no indexable events.",
    ]);
  }

  const errors: string[] = [];
  let latestBlock: bigint;
  try {
    latestBlock = await client.getBlockNumber();
  } catch (error) {
    return emptyResult(deploymentId, [
      `RPC getBlockNumber failed: ${
        error instanceof Error ? error.message : "unknown error"
      }`,
    ]);
  }

  const resolved = await resolveFromBlock({
    client,
    lastIndexedBlock: deployment.lastIndexedBlock,
    txHash: deployment.txHash,
    latestBlock,
  });
  errors.push(...resolved.errors);

  const fromBlock = resolved.fromBlock;
  if (fromBlock > latestBlock) {
    return {
      deploymentId,
      indexed: 0,
      fromBlock: fromBlock.toString(),
      toBlock: latestBlock.toString(),
      lastIndexedBlock: deployment.lastIndexedBlock,
      errors,
    };
  }

  const chunkSize = BigInt(readChunkSize());
  const address = deployment.contractAddress as Address;
  const eventAbi = abiEvents as unknown as Abi;

  let cursor = fromBlock;
  let indexed = 0;
  let highestComplete: bigint | null = null;
  const nowFallback = new Date();

  while (cursor <= latestBlock) {
    const chunkEnd =
      cursor + chunkSize - BigInt(1) > latestBlock
        ? latestBlock
        : cursor + chunkSize - BigInt(1);

    let logs: DecodedContractLog[] = [];
    try {
      logs = (await client.getContractEvents({
        address,
        abi: eventAbi,
        fromBlock: cursor,
        toBlock: chunkEnd,
        strict: false,
      })) as DecodedContractLog[];
    } catch (error) {
      // Per-event fallback when a bulk fetch fails (unknown / odd ABI items).
      const recovered: DecodedContractLog[] = [];
      for (const event of abiEvents) {
        try {
          const partial = (await client.getContractEvents({
            address,
            abi: [event] as unknown as Abi,
            eventName: event.name,
            fromBlock: cursor,
            toBlock: chunkEnd,
            strict: false,
          })) as DecodedContractLog[];
          recovered.push(...partial);
        } catch (eventError) {
          errors.push(
            `Event ${event.name} @ ${cursor}-${chunkEnd}: ${
              eventError instanceof Error
                ? eventError.message
                : "unknown error"
            }`,
          );
        }
      }
      if (recovered.length === 0 && abiEvents.length > 0) {
        errors.push(
          `RPC getContractEvents failed for blocks ${cursor}-${chunkEnd}: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
        // Stop advancing past the failed range so a later sync retries it.
        break;
      }
      logs = recovered;
    }

    const blockNumbers = logs
      .map((log) => log.blockNumber)
      .filter((b): b is bigint => b !== null && b !== undefined);

    const timestamps = await resolveBlockTimestamps(
      client,
      blockNumbers,
      errors,
    );

    const inserts: ContractEventInsert[] = [];
    for (const log of logs) {
      try {
        const blockKey = log.blockNumber?.toString();
        const timestamp =
          (blockKey ? timestamps.get(blockKey) : undefined) ?? nowFallback;
        const row = logToInsert(deployment.id, log, timestamp);
        if (row) inserts.push(row);
      } catch (error) {
        errors.push(
          `Skip log: ${error instanceof Error ? error.message : "unknown"}`,
        );
      }
    }

    try {
      indexed += await upsertContractEvents(inserts);
    } catch (error) {
      errors.push(
        `DB upsert failed for blocks ${cursor}-${chunkEnd}: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
      break;
    }

    highestComplete = chunkEnd;
    cursor = chunkEnd + BigInt(1);
  }

  let lastIndexedBlock = deployment.lastIndexedBlock;
  if (highestComplete !== null) {
    try {
      await setDeploymentLastIndexedBlock(
        deployment.id,
        highestComplete.toString(),
      );
      lastIndexedBlock = highestComplete.toString();
    } catch (error) {
      errors.push(
        `Failed to update lastIndexedBlock: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
    }
  }

  return {
    deploymentId: deployment.id,
    indexed,
    fromBlock: fromBlock.toString(),
    toBlock: highestComplete?.toString() ?? null,
    lastIndexedBlock,
    errors,
  };
}

/**
 * Index a deployment after verifying it belongs to `userId`.
 */
export async function indexOwnedDeploymentEvents(
  deploymentId: string,
  userId: string,
): Promise<IndexDeploymentResult> {
  const deployment = await getDeploymentForIndexing(deploymentId);
  const ownerId = userId.trim().toLowerCase();
  if (!deployment || deployment.userId.toLowerCase() !== ownerId) {
    throw new DeploymentsApiError(
      "NOT_FOUND",
      "Deployment not found.",
      404,
    );
  }
  return indexDeploymentEvents(deployment.id);
}

/**
 * Index every active deployment for a user. Continues on per-deployment errors.
 */
export async function indexAllUserDeployments(
  userId: string,
): Promise<IndexDeploymentResult[]> {
  const ids = await listActiveDeploymentIdsForUser(userId);
  const results: IndexDeploymentResult[] = [];
  for (const id of ids) {
    try {
      results.push(await indexDeploymentEvents(id));
    } catch (error) {
      results.push(
        emptyResult(id, [
          error instanceof Error ? error.message : "unknown indexing error",
        ]),
      );
    }
  }
  return results;
}
