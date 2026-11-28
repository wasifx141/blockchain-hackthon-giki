/**
 * Etherscan-compatible contract verification HTTP helpers.
 */

import type { ExplorerApiConfig } from "@/lib/verify/types";
import type { StandardJsonInput } from "@/lib/verify/build-standard-json";

export type ExplorerApiResponse = {
  status?: string;
  message?: string;
  result?: unknown;
};

export type SubmitVerificationInput = {
  config: ExplorerApiConfig;
  apiKey: string;
  address: string;
  /** `Contract.sol:Name` for standard-json. */
  contractNamePath: string;
  compilerVersion: string;
  standardJson: StandardJsonInput;
  /** Hex without 0x; omit / empty when none. */
  constructorArgumentsHex?: string;
  licenseType?: string;
};

function asResponse(data: unknown): ExplorerApiResponse {
  if (!data || typeof data !== "object") return {};
  const row = data as Record<string, unknown>;
  return {
    ...(typeof row.status === "string" ? { status: row.status } : {}),
    ...(typeof row.message === "string" ? { message: row.message } : {}),
    ...("result" in row ? { result: row.result } : {}),
  };
}

function resultAsString(result: unknown): string {
  if (typeof result === "string") return result;
  if (result === undefined || result === null) return "";
  try {
    return JSON.stringify(result);
  } catch {
    return String(result);
  }
}

async function postForm(
  apiUrl: string,
  fields: Record<string, string>,
): Promise<ExplorerApiResponse> {
  const body = new URLSearchParams(fields);
  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const text = await response.text();
  try {
    return asResponse(JSON.parse(text) as unknown);
  } catch {
    return {
      status: "0",
      message: "NOTOK",
      result: text.slice(0, 300) || `HTTP ${response.status}`,
    };
  }
}

async function getJson(
  apiUrl: string,
  params: Record<string, string>,
): Promise<ExplorerApiResponse> {
  const url = new URL(apiUrl);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const response = await fetch(url.toString(), { method: "GET" });
  const text = await response.text();
  try {
    return asResponse(JSON.parse(text) as unknown);
  } catch {
    return {
      status: "0",
      message: "NOTOK",
      result: text.slice(0, 300) || `HTTP ${response.status}`,
    };
  }
}

function sourceCodeFromGetSourceResult(result: unknown): string | null {
  if (Array.isArray(result) && result[0] && typeof result[0] === "object") {
    const row = result[0] as Record<string, unknown>;
    return typeof row.SourceCode === "string" ? row.SourceCode : null;
  }
  if (typeof result === "string") {
    const trimmed = result.trim();
    if (!trimmed || trimmed === "Contract source code not verified") {
      return null;
    }
    if (trimmed.startsWith("[")) {
      try {
        return sourceCodeFromGetSourceResult(JSON.parse(trimmed) as unknown);
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  return null;
}

/**
 * True when getsourcecode reports verified source.
 */
export function isAlreadyVerifiedResult(result: unknown): boolean {
  const source = sourceCodeFromGetSourceResult(result);
  if (!source) return false;
  const trimmed = source.trim();
  return trimmed.length > 0 && !/not verified/i.test(trimmed);
}

export async function fetchContractSourceStatus(input: {
  config: ExplorerApiConfig;
  apiKey: string;
  address: string;
}): Promise<{ verified: boolean; raw?: string }> {
  const response = await getJson(input.config.apiUrl, {
    module: "contract",
    action: "getsourcecode",
    address: input.address,
    apikey: input.apiKey,
  });

  const verified = isAlreadyVerifiedResult(response.result);
  return {
    verified,
    ...(response.result !== undefined
      ? { raw: resultAsString(response.result).slice(0, 500) }
      : {}),
  };
}

/**
 * POST verifysourcecode with standard JSON input.
 * Returns GUID on success, or a failure message.
 */
export async function submitSourceVerification(
  input: SubmitVerificationInput,
): Promise<
  | { ok: true; guid: string }
  | { ok: false; message: string; alreadyVerified?: boolean }
> {
  const fields: Record<string, string> = {
    module: "contract",
    action: "verifysourcecode",
    contractaddress: input.address,
    sourceCode: JSON.stringify(input.standardJson),
    codeformat: "solidity-standard-json-input",
    contractname: input.contractNamePath,
    compilerversion: input.compilerVersion,
    optimizationUsed: input.standardJson.settings.optimizer.enabled
      ? "1"
      : "0",
    runs: String(input.standardJson.settings.optimizer.runs),
    evmversion: input.standardJson.settings.evmVersion,
    licenseType: input.licenseType ?? "3",
    apikey: input.apiKey,
  };

  if (input.constructorArgumentsHex) {
    fields.constructorArguments = input.constructorArgumentsHex;
  }

  const response = await postForm(input.config.apiUrl, fields);
  const result = resultAsString(response.result).trim();
  const message = (response.message ?? "").trim();

  if (response.status === "1" && result) {
    return { ok: true, guid: result };
  }

  const combined = `${message} ${result}`.toLowerCase();
  if (
    combined.includes("already verified") ||
    combined.includes("already been verified")
  ) {
    return {
      ok: false,
      message: result || message || "Contract is already verified.",
      alreadyVerified: true,
    };
  }

  return {
    ok: false,
    message:
      result ||
      message ||
      "Explorer rejected the verification submission.",
  };
}

export type CheckVerifyStatusResult =
  | { state: "pending"; message: string }
  | { state: "success"; message: string }
  | { state: "failure"; message: string };

export async function checkVerificationStatus(input: {
  config: ExplorerApiConfig;
  apiKey: string;
  guid: string;
}): Promise<CheckVerifyStatusResult> {
  const response = await getJson(input.config.apiUrl, {
    module: "contract",
    action: "checkverifystatus",
    guid: input.guid,
    apikey: input.apiKey,
  });

  const result = resultAsString(response.result).trim();
  const lower = result.toLowerCase();

  if (lower.includes("pending") || lower.includes("queue")) {
    return { state: "pending", message: result || "Pending in queue" };
  }

  if (
    response.status === "1" ||
    lower.includes("pass") ||
    (lower.includes("verified") && !lower.includes("fail"))
  ) {
    return { state: "success", message: result || "Pass - Verified" };
  }

  return {
    state: "failure",
    message: result || response.message || "Verification failed on explorer.",
  };
}

const DEFAULT_POLL_MS = 3_000;
const DEFAULT_TIMEOUT_MS = 90_000;

/**
 * Poll checkverifystatus until success, failure, or timeout.
 */
export async function pollVerificationStatus(input: {
  config: ExplorerApiConfig;
  apiKey: string;
  guid: string;
  pollIntervalMs?: number;
  timeoutMs?: number;
}): Promise<CheckVerifyStatusResult> {
  const interval = input.pollIntervalMs ?? DEFAULT_POLL_MS;
  const timeout = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const started = Date.now();

  for (;;) {
    const status = await checkVerificationStatus({
      config: input.config,
      apiKey: input.apiKey,
      guid: input.guid,
    });
    if (status.state !== "pending") {
      return status;
    }
    if (Date.now() - started >= timeout) {
      return {
        state: "failure",
        message: `Verification timed out after ${Math.round(timeout / 1000)}s. GUID: ${input.guid}. Check the explorer later or retry.`,
      };
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
}
