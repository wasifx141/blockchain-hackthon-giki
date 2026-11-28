/**
 * Client helpers for /api/activity and /api/activity/sync.
 */

import {
  ACTIVITY_EVENT_KINDS,
  type ActivityFeedItem,
  type IndexDeploymentResult,
} from "@/lib/activity/types";

export type ActivityApiErrorCode =
  | "INVALID_BODY"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "DATABASE_UNAVAILABLE"
  | "INTERNAL_ERROR"
  | "NETWORK_ERROR"
  | "UNAUTHORIZED";

export type ActivityApiErrorBody = {
  success: false;
  code: ActivityApiErrorCode | string;
  message: string;
  details?: Record<string, unknown>;
};

export type FetchActivityParams = {
  deploymentId?: string;
  eventName?: string;
  limit?: number;
};

export type FetchActivitySuccess = {
  success: true;
  activity: ActivityFeedItem[];
};

export type FetchActivityResult = FetchActivitySuccess | ActivityApiErrorBody;

export type SyncActivityParams = {
  deploymentId?: string;
};

export type SyncActivitySuccess = {
  success: true;
  results: IndexDeploymentResult[];
  indexed: number;
};

export type SyncActivityResult = SyncActivitySuccess | ActivityApiErrorBody;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function parseErrorBody(data: unknown): ActivityApiErrorBody {
  if (
    isRecord(data) &&
    data.success === false &&
    typeof data.message === "string"
  ) {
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
    message: "Unexpected response from activity API.",
  };
}

function isActivityKind(value: unknown): value is ActivityFeedItem["kind"] {
  return (
    typeof value === "string" &&
    (ACTIVITY_EVENT_KINDS as readonly string[]).includes(value)
  );
}

function parseActivityItem(value: unknown): ActivityFeedItem | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.deploymentId !== "string" ||
    typeof value.contractName !== "string" ||
    typeof value.chainId !== "number" ||
    typeof value.eventName !== "string" ||
    !isActivityKind(value.kind) ||
    typeof value.title !== "string" ||
    typeof value.detail !== "string" ||
    typeof value.txHash !== "string" ||
    typeof value.blockNumber !== "string" ||
    typeof value.logIndex !== "number" ||
    typeof value.timestamp !== "number"
  ) {
    return null;
  }

  const args =
    value.args && typeof value.args === "object" && !Array.isArray(value.args)
      ? (value.args as Record<string, unknown>)
      : {};

  return {
    id: value.id,
    deploymentId: value.deploymentId,
    contractName: value.contractName,
    chainId: value.chainId,
    eventName: value.eventName,
    kind: value.kind,
    title: value.title,
    detail: value.detail,
    args,
    txHash: value.txHash,
    blockNumber: value.blockNumber,
    logIndex: value.logIndex,
    timestamp: value.timestamp,
    userAddress:
      typeof value.userAddress === "string" ? value.userAddress : null,
    explorerTxUrl:
      typeof value.explorerTxUrl === "string" ? value.explorerTxUrl : null,
  };
}

function parseIndexResult(value: unknown): IndexDeploymentResult | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.deploymentId !== "string" ||
    typeof value.indexed !== "number" ||
    !Array.isArray(value.errors)
  ) {
    return null;
  }
  return {
    deploymentId: value.deploymentId,
    indexed: value.indexed,
    fromBlock: typeof value.fromBlock === "string" ? value.fromBlock : null,
    toBlock: typeof value.toBlock === "string" ? value.toBlock : null,
    lastIndexedBlock:
      typeof value.lastIndexedBlock === "string"
        ? value.lastIndexedBlock
        : null,
    errors: value.errors.filter((e): e is string => typeof e === "string"),
  };
}

/**
 * GET /api/activity — list indexed events for the signed-in user.
 */
export async function fetchActivity(
  params?: FetchActivityParams,
  init?: { signal?: AbortSignal },
): Promise<FetchActivityResult> {
  const search = new URLSearchParams();
  if (params?.deploymentId) {
    search.set("deploymentId", params.deploymentId);
  }
  if (params?.eventName) {
    search.set("eventName", params.eventName);
  }
  if (params?.limit !== undefined) {
    search.set("limit", String(params.limit));
  }
  const qs = search.toString();

  let response: Response;
  try {
    response = await fetch(qs ? `/api/activity?${qs}` : "/api/activity", {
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
          : "Network error while loading activity.",
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Activity API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!response.ok) {
    return parseErrorBody(data);
  }

  if (!isRecord(data) || data.success !== true || !Array.isArray(data.activity)) {
    return parseErrorBody(data);
  }

  const activity: ActivityFeedItem[] = [];
  for (const row of data.activity) {
    const parsed = parseActivityItem(row);
    if (parsed) activity.push(parsed);
  }

  return { success: true, activity };
}

/**
 * POST /api/activity/sync — index events for one or all owned deployments.
 */
export async function syncActivity(
  params?: SyncActivityParams,
  init?: { signal?: AbortSignal },
): Promise<SyncActivityResult> {
  let response: Response;
  try {
    response = await fetch("/api/activity/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        params?.deploymentId ? { deploymentId: params.deploymentId } : {},
      ),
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
          : "Network error while syncing activity.",
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Activity sync API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!response.ok) {
    return parseErrorBody(data);
  }

  if (!isRecord(data) || data.success !== true || !Array.isArray(data.results)) {
    return parseErrorBody(data);
  }

  const results: IndexDeploymentResult[] = [];
  for (const row of data.results) {
    const parsed = parseIndexResult(row);
    if (parsed) results.push(parsed);
  }

  const indexed =
    typeof data.indexed === "number"
      ? data.indexed
      : results.reduce((sum, row) => sum + row.indexed, 0);

  return { success: true, results, indexed };
}
