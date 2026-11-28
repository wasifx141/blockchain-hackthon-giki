/**
 * Server-side JSON-RPC forwarder.
 * The browser talks to /api/rpc/:chainId. This module rotates healthy
 * upstreams, skips endpoints that just rate-limited, and caches cheap reads
 * so a deploy does not stampede public Fuji RPCs.
 */

import { getSupportedChain } from "@/lib/chains";

type JsonRpcError = {
  code?: number;
  message?: string;
};

type JsonRpcResponse = {
  jsonrpc?: string;
  id?: unknown;
  result?: unknown;
  error?: JsonRpcError;
};

const COOLDOWN_MS = 8_000;

const cache = new Map<string, { expires: number; body: string }>();
const inflight = new Map<string, Promise<{ status: number; body: string }>>();
const cooledUntil = new Map<string, number>();

function cacheTtlMs(method: string, params: unknown): number {
  switch (method) {
    case "eth_chainId":
      return 60 * 60 * 1000;
    case "eth_blockNumber":
      return 2_000;
    case "eth_gasPrice":
    case "eth_maxPriorityFeePerGas":
      return 4_000;
    case "eth_getBalance":
      return 4_000;
    case "eth_getBlockByNumber": {
      const tag = Array.isArray(params) ? params[0] : undefined;
      if (tag === "latest" || tag === "pending") return 2_000;
      return 15_000;
    }
    default:
      return 0;
  }
}

function isRateLimited(status: number, payload: JsonRpcResponse | null): boolean {
  if (status === 429 || status === 408) return true;
  const message = payload?.error?.message?.toLowerCase() ?? "";
  const code = payload?.error?.code;
  if (code === -32005) return true;
  return (
    message.includes("rate limit") ||
    message.includes("rate-limited") ||
    message.includes("too many requests") ||
    message.includes("request exceeds defined limit") ||
    message.includes("exceeds defined limit") ||
    message.includes("unauthorized")
  );
}

function isUpstreamFailure(status: number, payload: JsonRpcResponse | null): boolean {
  if (status >= 500 || status === 429 || status === 408) return true;
  if (!payload || typeof payload !== "object") return true;
  // Execution reverts and invalid params are real answers — return them.
  return isRateLimited(status, payload);
}

async function postUpstream(
  url: string,
  rawBody: string,
  ignoreCooldown = false,
): Promise<{ ok: boolean; skipped: boolean; body: string }> {
  const cooled = cooledUntil.get(url) ?? 0;
  if (!ignoreCooldown && cooled > Date.now()) {
    return { ok: false, skipped: true, body: "" };
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: rawBody,
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
  } catch {
    cooledUntil.set(url, Date.now() + COOLDOWN_MS);
    return { ok: false, skipped: false, body: "" };
  }

  const text = await response.text();
  let payload: JsonRpcResponse | null = null;
  try {
    payload = JSON.parse(text) as JsonRpcResponse;
  } catch {
    payload = null;
  }

  if (!response.ok || isUpstreamFailure(response.status, payload)) {
    cooledUntil.set(url, Date.now() + COOLDOWN_MS);
    return { ok: false, skipped: false, body: text };
  }

  return { ok: true, skipped: false, body: text };
}

/**
 * Forward one JSON-RPC request (object or batch) to the first healthy upstream.
 */
export async function forwardRpc(
  chainId: number,
  payload: unknown,
): Promise<{ status: number; body: string }> {
  const chain = getSupportedChain(chainId);
  if (!chain) {
    return {
      status: 400,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Unsupported chain." },
      }),
    };
  }

  const rawBody = JSON.stringify(payload);
  const single =
    payload &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    "method" in payload
      ? (payload as { method?: unknown; params?: unknown; id?: unknown })
      : null;

  const method = typeof single?.method === "string" ? single.method : null;
  const ttl = method ? cacheTtlMs(method, single?.params) : 0;
  const cacheKey = ttl > 0 ? `${chainId}:${rawBody}` : null;

  if (cacheKey) {
    const hit = cache.get(cacheKey);
    if (hit && hit.expires > Date.now()) {
      return { status: 200, body: hit.body };
    }
  }

  const remember = (body: string): { status: number; body: string } => {
    if (cacheKey) {
      cache.set(cacheKey, { expires: Date.now() + ttl, body });
    }
    return { status: 200, body };
  };

  const run = async (): Promise<{ status: number; body: string }> => {
    const attempt = async (ignoreCooldown: boolean) => {
      let lastBody = "";
      let tried = false;
      for (const url of chain.rpcUrls) {
        const result = await postUpstream(url, rawBody, ignoreCooldown);
        if (result.skipped) continue;
        tried = true;
        if (result.ok) return { hit: result.body, lastBody, tried };
        if (result.body) lastBody = result.body;
      }
      return { hit: null as string | null, lastBody, tried };
    };

    const first = await attempt(false);
    if (first.hit) return remember(first.hit);

    // A previous burst cooled every upstream. Try them again instead of
    // inventing a rate-limit error with no request.
    if (!first.tried) {
      for (const url of chain.rpcUrls) cooledUntil.delete(url);
    }
    const second = await attempt(true);
    if (second.hit) return remember(second.hit);

    const lastBody = second.lastBody || first.lastBody;
    return {
      status: 503,
      body:
        lastBody ||
        JSON.stringify({
          jsonrpc: "2.0",
          id: single?.id ?? null,
          error: {
            code: -32005,
            message: "Every RPC upstream failed. Retry the deploy.",
          },
        }),
    };
  };

  if (!cacheKey) {
    return run();
  }

  const existing = inflight.get(cacheKey);
  if (existing) {
    return existing;
  }

  const pending = run().finally(() => {
    inflight.delete(cacheKey);
  });
  inflight.set(cacheKey, pending);
  return pending;
}
