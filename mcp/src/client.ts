/**
 * HTTP client for the ChainPilot app. Tool handlers never throw for a down
 * app or a rejected key — they return a plain-language envelope.
 */

import { missingApiKey, rejectedApiKey, unexpected, unreachable } from "./copy.js";
import { isMcpEnvelope, type McpEnvelope } from "./types.js";

export type GenerateInput = {
  message: string;
  sessionId?: string;
  retryCompile?: boolean;
};

export type ConfirmDeployInput = {
  sessionId: string;
  confirmed: boolean;
  confirmMainnet?: boolean;
  constructorArgs?: string[];
};

export interface ChainpilotClient {
  listChains(): Promise<McpEnvelope>;
  generate(input: GenerateInput): Promise<McpEnvelope>;
  compile(sessionId: string): Promise<McpEnvelope>;
  prepare(sessionId: string): Promise<McpEnvelope>;
  confirmDeploy(input: ConfirmDeployInput): Promise<McpEnvelope>;
  status(sessionId: string): Promise<McpEnvelope>;
  pack(sessionId: string): Promise<McpEnvelope>;
}

const TIMEOUT_MS = {
  generate: 180_000,
  compile: 120_000,
  deploy: 180_000,
  default: 20_000,
} as const;

export type HttpClientOptions = {
  baseUrl: string;
  apiKey?: string;
};

export function createHttpClient(options: HttpClientOptions): ChainpilotClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const apiKey = options.apiKey?.trim() || undefined;

  async function send(
    path: string,
    init: { method: "GET" | "POST"; body?: unknown; timeoutMs: number },
  ): Promise<McpEnvelope> {
    if (!apiKey) return missingApiKey();

    let response: Response;
    try {
      response = await fetch(new URL(path, baseUrl), {
        method: init.method,
        headers: {
          accept: "application/json",
          authorization: `Bearer ${apiKey}`,
          ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(init.timeoutMs),
      });
    } catch {
      return unreachable(baseUrl);
    }

    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      if (response.status === 401) return rejectedApiKey();
      return unexpected();
    }

    if (isMcpEnvelope(parsed)) return parsed;
    if (response.status === 401) return rejectedApiKey();
    return unexpected();
  }

  return {
    listChains: () => send("/api/mcp/chains", { method: "GET", timeoutMs: TIMEOUT_MS.default }),
    generate: (input) =>
      send("/api/mcp/generate", {
        method: "POST",
        timeoutMs: TIMEOUT_MS.generate,
        body: {
          message: input.message,
          ...(input.sessionId ? { sessionId: input.sessionId } : {}),
          ...(input.retryCompile ? { retryCompile: true } : {}),
        },
      }),
    compile: (sessionId) =>
      send("/api/mcp/compile", {
        method: "POST",
        timeoutMs: TIMEOUT_MS.compile,
        body: { sessionId },
      }),
    prepare: (sessionId) =>
      send("/api/mcp/prepare", {
        method: "POST",
        timeoutMs: TIMEOUT_MS.default,
        body: { sessionId },
      }),
    confirmDeploy: (input) =>
      send("/api/mcp/deploy", {
        method: "POST",
        timeoutMs: TIMEOUT_MS.deploy,
        body: {
          sessionId: input.sessionId,
          confirmed: input.confirmed === true,
          ...(input.confirmMainnet === true ? { confirmMainnet: true } : {}),
          ...(input.constructorArgs ? { constructorArgs: input.constructorArgs } : {}),
        },
      }),
    status: (sessionId) =>
      send(`/api/mcp/sessions/${encodeURIComponent(sessionId)}`, {
        method: "GET",
        timeoutMs: TIMEOUT_MS.default,
      }),
    pack: (sessionId) =>
      send(`/api/mcp/sessions/${encodeURIComponent(sessionId)}/pack`, {
        method: "GET",
        timeoutMs: TIMEOUT_MS.default,
      }),
  };
}

export function createHttpClientFromEnv(
  overrides: Partial<HttpClientOptions> = {},
): ChainpilotClient {
  return createHttpClient({
    baseUrl:
      overrides.baseUrl?.trim() ||
      process.env.CHAINPILOT_BASE_URL?.trim() ||
      "http://localhost:3000",
    apiKey: overrides.apiKey ?? process.env.CHAINPILOT_API_KEY,
  });
}
