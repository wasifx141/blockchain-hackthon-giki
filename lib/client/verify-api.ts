/**
 * Client helper for POST /api/verify (explorer source verification).
 */

import {
  parseDeploymentRecord,
  type DeploymentsApiErrorBody,
} from "@/lib/client/deployments-api";
import type { DeploymentRecord } from "@/lib/deployments/types";
import type { VerifyErrorCode } from "@/lib/verify/types";

export type VerifyApiSuccess = {
  success: true;
  alreadyVerified: boolean;
  message: string;
  explorerUrl?: string;
  deployment: DeploymentRecord;
};

export type VerifyApiFailure = {
  success: false;
  code: VerifyErrorCode | string;
  message: string;
  guid?: string;
  explorerUrl?: string;
  deployment?: DeploymentRecord;
};

export type VerifyApiResult = VerifyApiSuccess | VerifyApiFailure;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

/**
 * POST /api/verify — verify deployment source on the block explorer.
 */
export async function postVerifyDeployment(
  deploymentId: string,
  init?: { signal?: AbortSignal },
): Promise<VerifyApiResult> {
  let response: Response;
  try {
    response = await fetch("/api/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deploymentId }),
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
          : "Network error while verifying on the explorer.",
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Verify API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!isRecord(data)) {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: "Unexpected response from verify API.",
    };
  }

  const deployment = parseDeploymentRecord(data.deployment);
  const explorerUrl =
    typeof data.explorerUrl === "string" ? data.explorerUrl : undefined;
  const message =
    typeof data.message === "string"
      ? data.message
      : "Unexpected verify response.";

  if (data.success === true && deployment) {
    return {
      success: true,
      alreadyVerified: data.alreadyVerified === true,
      message,
      ...(explorerUrl ? { explorerUrl } : {}),
      deployment,
    };
  }

  const failure: VerifyApiFailure = {
    success: false,
    code: typeof data.code === "string" ? data.code : "INTERNAL_ERROR",
    message,
    ...(typeof data.guid === "string" ? { guid: data.guid } : {}),
    ...(explorerUrl ? { explorerUrl } : {}),
    ...(deployment ? { deployment } : {}),
  };

  // Prefer server message even on non-OK HTTP.
  if (!response.ok && failure.message) {
    return failure;
  }

  if (!deployment && isRecord(data) && data.success === false) {
    const body = data as DeploymentsApiErrorBody;
    return {
      success: false,
      code: body.code,
      message: body.message,
    };
  }

  return failure;
}
