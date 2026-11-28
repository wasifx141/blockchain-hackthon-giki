/**
 * Browser client for POST /api/chat and /api/chat/sessions.
 */

import type {
  ChatCompileError,
  ChatPriorMessage,
  ChatRequest,
  ChatResponse,
} from "@/lib/ai/types";
import type {
  ChatSessionDetail,
  ChatSessionSummary,
} from "@/lib/chat/types";

export type ChatApiError = {
  error: string;
  status: number;
};

function readErrorMessage(json: unknown, fallback: string): string {
  if (!json || typeof json !== "object") {
    return fallback;
  }
  const row = json as Record<string, unknown>;
  if (typeof row.error === "string" && row.error.trim()) {
    return row.error;
  }
  if (typeof row.message === "string" && row.message.trim()) {
    return row.message;
  }
  return fallback;
}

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
    throw {
      error: readErrorMessage(
        json,
        `Chat request failed (HTTP ${response.status}).`,
      ),
      status: response.status,
    } satisfies ChatApiError;
  }

  return json as ChatResponse;
}

export async function fetchChatSessions(
  params: { walletAddress: string },
  init?: { signal?: AbortSignal },
): Promise<ChatSessionSummary[]> {
  const search = new URLSearchParams({
    walletAddress: params.walletAddress,
  });
  const response = await fetch(`/api/chat/sessions?${search.toString()}`, {
    method: "GET",
    signal: init?.signal,
  });

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw {
      error: `Sessions API returned non-JSON (HTTP ${response.status}).`,
      status: response.status,
    } satisfies ChatApiError;
  }

  if (!response.ok) {
    throw {
      error: readErrorMessage(
        json,
        `Failed to load chat history (HTTP ${response.status}).`,
      ),
      status: response.status,
    } satisfies ChatApiError;
  }

  if (
    !json ||
    typeof json !== "object" ||
    (json as { success?: unknown }).success !== true ||
    !Array.isArray((json as { sessions?: unknown }).sessions)
  ) {
    throw {
      error: "Unexpected sessions response.",
      status: response.status,
    } satisfies ChatApiError;
  }

  return (json as { sessions: ChatSessionSummary[] }).sessions;
}

export async function fetchChatSession(
  params: { sessionId: string; walletAddress: string },
  init?: { signal?: AbortSignal },
): Promise<ChatSessionDetail> {
  const search = new URLSearchParams({
    walletAddress: params.walletAddress,
  });
  const response = await fetch(
    `/api/chat/sessions/${encodeURIComponent(params.sessionId)}?${search}`,
    {
      method: "GET",
      signal: init?.signal,
    },
  );

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw {
      error: `Session API returned non-JSON (HTTP ${response.status}).`,
      status: response.status,
    } satisfies ChatApiError;
  }

  if (!response.ok) {
    throw {
      error: readErrorMessage(
        json,
        `Failed to load conversation (HTTP ${response.status}).`,
      ),
      status: response.status,
    } satisfies ChatApiError;
  }

  if (
    !json ||
    typeof json !== "object" ||
    (json as { success?: unknown }).success !== true ||
    !(json as { session?: unknown }).session
  ) {
    throw {
      error: "Unexpected session response.",
      status: response.status,
    } satisfies ChatApiError;
  }

  return (json as { session: ChatSessionDetail }).session;
}

export async function createChatSessionClient(
  params: { walletAddress: string; title?: string },
  init?: { signal?: AbortSignal },
): Promise<ChatSessionSummary> {
  const response = await fetch("/api/chat/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      walletAddress: params.walletAddress,
      ...(params.title ? { title: params.title } : {}),
    }),
    signal: init?.signal,
  });

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw {
      error: `Create session returned non-JSON (HTTP ${response.status}).`,
      status: response.status,
    } satisfies ChatApiError;
  }

  if (!response.ok) {
    throw {
      error: readErrorMessage(
        json,
        `Failed to create conversation (HTTP ${response.status}).`,
      ),
      status: response.status,
    } satisfies ChatApiError;
  }

  if (
    !json ||
    typeof json !== "object" ||
    (json as { success?: unknown }).success !== true ||
    !(json as { session?: unknown }).session
  ) {
    throw {
      error: "Unexpected create-session response.",
      status: response.status,
    } satisfies ChatApiError;
  }

  return (json as { session: ChatSessionSummary }).session;
}

export async function deleteChatSessionClient(
  params: { sessionId: string; walletAddress: string },
  init?: { signal?: AbortSignal },
): Promise<void> {
  const search = new URLSearchParams({
    walletAddress: params.walletAddress,
  });
  const response = await fetch(
    `/api/chat/sessions/${encodeURIComponent(params.sessionId)}?${search}`,
    {
      method: "DELETE",
      signal: init?.signal,
    },
  );

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw {
      error: `Delete session returned non-JSON (HTTP ${response.status}).`,
      status: response.status,
    } satisfies ChatApiError;
  }

  if (!response.ok) {
    throw {
      error: readErrorMessage(
        json,
        `Failed to delete conversation (HTTP ${response.status}).`,
      ),
      status: response.status,
    } satisfies ChatApiError;
  }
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

export type {
  ChatCompileError,
  ChatPriorMessage,
  ChatRequest,
  ChatResponse,
};
export type { ChatSessionDetail, ChatSessionSummary };
