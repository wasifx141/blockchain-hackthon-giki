/**
 * Browser client for POST /api/convert/analyze and POST /api/convert.
 */

import type {
  ConvertAnalyzeFailure,
  ConvertAnalyzeSuccess,
} from "@/lib/conversion/analyze";
import type {
  ConvertRetargetFailure,
  ConvertRetargetSuccess,
} from "@/lib/conversion/retarget";

export type ConvertApiError = {
  success: false;
  code: string;
  message: string;
  errors?: string[];
  details?: string[];
};

function asError(
  data: unknown,
  fallback: string,
  status: number,
): ConvertApiError {
  if (data && typeof data === "object") {
    const row = data as Record<string, unknown>;
    const message =
      typeof row.message === "string" && row.message.trim()
        ? row.message
        : fallback;
    const code =
      typeof row.code === "string" && row.code.trim()
        ? row.code
        : status >= 500
          ? "INTERNAL_ERROR"
          : "INVALID_BODY";
    const err: ConvertApiError = {
      success: false,
      code,
      message,
    };
    if (Array.isArray(row.errors)) {
      err.errors = row.errors.filter((e): e is string => typeof e === "string");
    }
    if (Array.isArray(row.details)) {
      err.details = row.details.filter((e): e is string => typeof e === "string");
    }
    return err;
  }
  return { success: false, code: "NETWORK_ERROR", message: fallback };
}

export type AnalyzeConvertParams = {
  source: string;
  contractName?: string;
  sourceChainId?: number;
};

export type AnalyzeConvertResult = ConvertAnalyzeSuccess | ConvertApiError;

export async function analyzeConvert(
  params: AnalyzeConvertParams,
  init?: { signal?: AbortSignal },
): Promise<AnalyzeConvertResult> {
  let response: Response;
  try {
    response = await fetch("/api/convert/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        source: params.source,
        ...(params.contractName ? { contractName: params.contractName } : {}),
        ...(params.sourceChainId !== undefined
          ? { sourceChainId: params.sourceChainId }
          : {}),
      }),
      signal: init?.signal,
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
          : "Network error while analyzing contract.",
    };
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Analyze API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!response.ok) {
    return asError(
      json,
      `Analyze failed (HTTP ${response.status}).`,
      response.status,
    );
  }

  if (
    !json ||
    typeof json !== "object" ||
    (json as { success?: unknown }).success !== true
  ) {
    return asError(json, "Unexpected analyze response.", response.status);
  }

  return json as ConvertAnalyzeSuccess;
}

export type ConvertParams = {
  source: string;
  contractName: string;
  targetChainId: number;
  sourceChainId?: number;
  originalDeploymentId?: string;
  summary?: string;
  compile?: boolean;
};

export type ConvertResult = ConvertRetargetSuccess | ConvertApiError;

export async function convertContract(
  params: ConvertParams,
  init?: { signal?: AbortSignal },
): Promise<ConvertResult> {
  let response: Response;
  try {
    response = await fetch("/api/convert", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        source: params.source,
        contractName: params.contractName,
        targetChainId: params.targetChainId,
        ...(params.sourceChainId !== undefined
          ? { sourceChainId: params.sourceChainId }
          : {}),
        ...(params.originalDeploymentId
          ? { originalDeploymentId: params.originalDeploymentId }
          : {}),
        ...(params.summary ? { summary: params.summary } : {}),
        ...(params.compile !== undefined ? { compile: params.compile } : {}),
      }),
      signal: init?.signal,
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
          : "Network error while converting contract.",
    };
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Convert API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  if (!response.ok) {
    return asError(
      json,
      `Convert failed (HTTP ${response.status}).`,
      response.status,
    );
  }

  if (
    !json ||
    typeof json !== "object" ||
    (json as { success?: unknown }).success !== true
  ) {
    return asError(json, "Unexpected convert response.", response.status);
  }

  return json as ConvertRetargetSuccess;
}

export function isConvertApiError(
  value: unknown,
): value is ConvertApiError | ConvertAnalyzeFailure | ConvertRetargetFailure {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { success?: unknown }).success === false &&
    typeof (value as { message?: unknown }).message === "string"
  );
}
