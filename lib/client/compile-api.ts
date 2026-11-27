/**
 * Browser client for POST /api/compile.
 */

import type {
  CompileErrorResponse,
  CompileRequest,
  CompileResponse,
  CompileSuccessResponse,
} from "@/lib/pipeline/types";

export async function postCompile(
  body: CompileRequest,
  init?: { signal?: AbortSignal },
): Promise<CompileResponse> {
  const response = await fetch("/api/compile", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: init?.signal,
  });

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      message: `Compile API returned non-JSON (HTTP ${response.status}).`,
    };
  }

  return json as CompileResponse;
}

export function isCompileSuccess(
  value: CompileResponse,
): value is CompileSuccessResponse {
  return value.success === true;
}

export function isCompileError(
  value: CompileResponse,
): value is CompileErrorResponse {
  return value.success === false;
}

export type { CompileRequest, CompileResponse, CompileSuccessResponse };
