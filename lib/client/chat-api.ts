/**
 * Browser client for POST /api/chat.
 */

import type {
  ChatCompileError,
  ChatRequest,
  ChatResponse,
} from "@/lib/ai/types";

export type ChatApiError = {
  error: string;
  status: number;
};

export async function postChat(
  body: ChatRequest,
  init?: { signal?: AbortSignal },
): Promise<ChatResponse> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: init?.signal,
  });

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw {
      error: `Chat API returned non-JSON (HTTP ${response.status}).`,
      status: response.status,
    } satisfies ChatApiError;
  }

  if (!response.ok) {
    const message =
      json &&
      typeof json === "object" &&
      "error" in json &&
      typeof (json as { error: unknown }).error === "string"
        ? (json as { error: string }).error
        : `Chat request failed (HTTP ${response.status}).`;
    throw { error: message, status: response.status } satisfies ChatApiError;
  }

  return json as ChatResponse;
}

export function isChatApiError(value: unknown): value is ChatApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as ChatApiError).error === "string" &&
    "status" in value &&
    typeof (value as ChatApiError).status === "number"
  );
}

export type { ChatCompileError, ChatRequest, ChatResponse };
