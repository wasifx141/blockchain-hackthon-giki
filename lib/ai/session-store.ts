/**
 * In-memory chat session store for Phase 4.
 * Not durable across server restarts — fine for hackathon / single-node dev.
 *
 * - Stores only user/assistant turns (system prompt is rebuilt each request)
 * - Trims to the last N messages for token efficiency
 * - Keeps lastContract separately so revisions do not require replaying full source every turn
 */

import {
  AI_SESSION_DEFAULTS,
  type ChatMessage,
  type ChatSession,
  type SessionContractSnapshot,
} from "@/lib/ai/types";

type SessionStoreOptions = {
  maxHistoryMessages?: number;
  ttlMs?: number;
  sweepIntervalMs?: number;
};

function isNonEmptySessionId(sessionId: string): boolean {
  return typeof sessionId === "string" && sessionId.trim().length > 0;
}

export class ChatSessionStore {
  private readonly sessions = new Map<string, ChatSession>();
  private readonly maxHistoryMessages: number;
  private readonly ttlMs: number;
  private readonly sweepIntervalMs: number;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: SessionStoreOptions = {}) {
    this.maxHistoryMessages =
      options.maxHistoryMessages ?? AI_SESSION_DEFAULTS.maxHistoryMessages;
    this.ttlMs = options.ttlMs ?? AI_SESSION_DEFAULTS.ttlMs;
    this.sweepIntervalMs =
      options.sweepIntervalMs ?? AI_SESSION_DEFAULTS.sweepIntervalMs;
  }

  /** Start background eviction (safe to call multiple times). */
  startSweeper(): void {
    if (this.sweepTimer) {
      return;
    }
    this.sweepTimer = setInterval(() => {
      this.evictExpired();
    }, this.sweepIntervalMs);
    // Unref so the timer does not keep Node processes alive in scripts.
    if (typeof this.sweepTimer === "object" && "unref" in this.sweepTimer) {
      this.sweepTimer.unref?.();
    }
  }

  stopSweeper(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  clear(): void {
    this.sessions.clear();
  }

  size(): number {
    return this.sessions.size;
  }

  /**
   * Get an existing session or create a new empty one.
   * Evicts expired sessions lazily on access.
   */
  getOrCreate(sessionId: string): ChatSession {
    if (!isNonEmptySessionId(sessionId)) {
      throw new Error("sessionId must be a non-empty string");
    }

    const id = sessionId.trim();
    this.evictExpired();

    const existing = this.sessions.get(id);
    if (existing) {
      if (this.isExpired(existing)) {
        this.sessions.delete(id);
      } else {
        return existing;
      }
    }

    const now = Date.now();
    const session: ChatSession = {
      id,
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    this.sessions.set(id, session);
    return session;
  }

  get(sessionId: string): ChatSession | undefined {
    if (!isNonEmptySessionId(sessionId)) {
      return undefined;
    }
    const session = this.sessions.get(sessionId.trim());
    if (!session) {
      return undefined;
    }
    if (this.isExpired(session)) {
      this.sessions.delete(session.id);
      return undefined;
    }
    return session;
  }

  /** Append a user or assistant turn and trim history. */
  appendMessage(
    sessionId: string,
    role: ChatMessage["role"],
    content: string,
  ): ChatSession {
    const session = this.getOrCreate(sessionId);
    const trimmed = content.trim();
    if (!trimmed) {
      throw new Error("message content must be non-empty");
    }

    session.messages.push({
      role,
      content: trimmed,
      createdAt: Date.now(),
    });
    session.updatedAt = Date.now();
    this.trimMessages(session);
    return session;
  }

  /**
   * Replace the session transcript (edit / retry). Does not append.
   * Empty array clears history. Trims to the rolling window.
   */
  replaceMessages(
    sessionId: string,
    messages: Array<{ role: ChatMessage["role"]; content: string }>,
  ): ChatSession {
    const session = this.getOrCreate(sessionId);
    const now = Date.now();
    session.messages = messages
      .map((m) => ({
        role: m.role,
        content: m.content.trim(),
        createdAt: now,
      }))
      .filter((m) => m.content.length > 0);
    session.updatedAt = now;
    this.trimMessages(session);
    return session;
  }

  /**
   * Persist the latest gate-passing contract for revision context.
   * Does not put the full source into the rolling message window.
   */
  setLastContract(
    sessionId: string,
    snapshot: Omit<SessionContractSnapshot, "updatedAt">,
  ): ChatSession {
    const session = this.getOrCreate(sessionId);
    session.lastContract = {
      ...snapshot,
      updatedAt: Date.now(),
    };
    session.updatedAt = Date.now();
    return session;
  }

  clearLastContract(sessionId: string): void {
    const session = this.get(sessionId);
    if (!session) {
      return;
    }
    delete session.lastContract;
    session.updatedAt = Date.now();
  }

  /**
   * History for the provider: last N user/assistant messages only.
   * System prompt is supplied separately by the orchestrator.
   */
  getTrimmedHistory(sessionId: string): ChatMessage[] {
    const session = this.get(sessionId);
    if (!session) {
      return [];
    }
    return session.messages.slice(-this.maxHistoryMessages);
  }

  evictExpired(now = Date.now()): number {
    let removed = 0;
    for (const [id, session] of this.sessions) {
      if (now - session.updatedAt > this.ttlMs) {
        this.sessions.delete(id);
        removed += 1;
      }
    }
    return removed;
  }

  private isExpired(session: ChatSession, now = Date.now()): boolean {
    return now - session.updatedAt > this.ttlMs;
  }

  private trimMessages(session: ChatSession): void {
    if (session.messages.length <= this.maxHistoryMessages) {
      return;
    }
    session.messages = session.messages.slice(-this.maxHistoryMessages);
  }
}

/**
 * Bump when ChatSessionStore public API changes.
 * Next.js HMR keeps the global singleton across reloads; without a version
 * check, an old instance can miss new methods (e.g. replaceMessages) and 500.
 */
const CHAT_SESSION_STORE_VERSION = 2;

/** Process-wide store for the Next.js API route. */
const globalForSessions = globalThis as typeof globalThis & {
  __chainpilotChatSessions?: ChatSessionStore;
  __chainpilotChatSessionsVersion?: number;
};

function isCompatibleStore(store: ChatSessionStore | undefined): boolean {
  return (
    !!store &&
    globalForSessions.__chainpilotChatSessionsVersion ===
      CHAT_SESSION_STORE_VERSION &&
    typeof store.replaceMessages === "function" &&
    typeof store.clearLastContract === "function"
  );
}

export function getChatSessionStore(): ChatSessionStore {
  if (!isCompatibleStore(globalForSessions.__chainpilotChatSessions)) {
    globalForSessions.__chainpilotChatSessions?.stopSweeper();
    const store = new ChatSessionStore();
    store.startSweeper();
    globalForSessions.__chainpilotChatSessions = store;
    globalForSessions.__chainpilotChatSessionsVersion =
      CHAT_SESSION_STORE_VERSION;
  }
  return globalForSessions.__chainpilotChatSessions!;
}
