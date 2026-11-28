/**
 * Persist the open chat thread across workspace navigation (and same-tab refresh).
 * Session id already lives in sessionStorage; this stores the UI transcript.
 */

import type { ChatResponse } from "@/lib/ai/types";

export const CHAT_TRANSCRIPT_STORAGE_KEY = "chainpilot.chatTranscript.v1";

export type ChatUiMessage = {
  id: string;
  role: "user" | "assistant" | "system" | "error";
  content: string;
};

export type ChatTranscriptSnapshot = {
  sessionId: string;
  messages: ChatUiMessage[];
  latestReady: ChatResponse | null;
  input: string;
  /** True when a request was in flight when the panel unmounted. */
  pending: boolean;
  updatedAt: number;
};

const memoryCache = new Map<string, ChatTranscriptSnapshot>();

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof sessionStorage !== "undefined";
}

function isUiRole(
  value: unknown,
): value is ChatUiMessage["role"] {
  return (
    value === "user" ||
    value === "assistant" ||
    value === "system" ||
    value === "error"
  );
}

function parseMessages(value: unknown): ChatUiMessage[] | null {
  if (!Array.isArray(value)) return null;
  const out: ChatUiMessage[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") return null;
    const m = row as Record<string, unknown>;
    if (typeof m.id !== "string" || !m.id.trim()) return null;
    if (!isUiRole(m.role)) return null;
    if (typeof m.content !== "string") return null;
    out.push({ id: m.id, role: m.role, content: m.content });
  }
  return out;
}

function parseLatestReady(value: unknown): ChatResponse | null {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.message !== "string") return null;
  if (typeof row.readyToCompile !== "boolean") return null;
  if (typeof row.sessionId !== "string") return null;
  return value as ChatResponse;
}

function parseSnapshot(raw: string): ChatTranscriptSnapshot | null {
  try {
    const parsed = JSON.parse(raw) as Partial<ChatTranscriptSnapshot>;
    if (typeof parsed.sessionId !== "string" || !parsed.sessionId.trim()) {
      return null;
    }
    const messages = parseMessages(parsed.messages);
    if (!messages) return null;
    return {
      sessionId: parsed.sessionId.trim(),
      messages,
      latestReady: parseLatestReady(parsed.latestReady),
      input: typeof parsed.input === "string" ? parsed.input : "",
      pending: parsed.pending === true,
      updatedAt:
        typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

/** Read the transcript for a session (memory first, then sessionStorage). */
export function loadChatTranscript(
  sessionId: string,
): ChatTranscriptSnapshot | null {
  const id = sessionId.trim();
  if (!id) return null;

  const cached = memoryCache.get(id);
  if (cached) return cached;

  if (!canUseStorage()) return null;
  const raw = sessionStorage.getItem(CHAT_TRANSCRIPT_STORAGE_KEY);
  if (!raw) return null;
  const snap = parseSnapshot(raw);
  if (!snap || snap.sessionId !== id) return null;
  memoryCache.set(id, snap);
  return snap;
}

/** Persist (and cache) the open thread for this session. */
export function saveChatTranscript(
  snap: Omit<ChatTranscriptSnapshot, "updatedAt">,
): ChatTranscriptSnapshot {
  const full: ChatTranscriptSnapshot = {
    ...snap,
    sessionId: snap.sessionId.trim(),
    updatedAt: Date.now(),
  };
  memoryCache.set(full.sessionId, full);
  if (canUseStorage()) {
    sessionStorage.setItem(CHAT_TRANSCRIPT_STORAGE_KEY, JSON.stringify(full));
  }
  return full;
}

/** Drop a session from the cache (and clear storage if it was the active one). */
export function clearChatTranscript(sessionId?: string): void {
  const id = sessionId?.trim();
  if (id) {
    memoryCache.delete(id);
  } else {
    memoryCache.clear();
  }
  if (!canUseStorage()) return;
  if (!id) {
    sessionStorage.removeItem(CHAT_TRANSCRIPT_STORAGE_KEY);
    return;
  }
  const raw = sessionStorage.getItem(CHAT_TRANSCRIPT_STORAGE_KEY);
  if (!raw) return;
  const snap = parseSnapshot(raw);
  if (snap?.sessionId === id) {
    sessionStorage.removeItem(CHAT_TRANSCRIPT_STORAGE_KEY);
  }
}
