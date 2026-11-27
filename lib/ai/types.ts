/**
 * Types for the ChainPilot AI chat / contract-generation layer (Phase 4).
 * Keep the public chat response stable — the frontend and compile pipeline depend on it.
 */

/** Optional compile-failure feedback from a prior POST /api/compile attempt. */
export type ChatCompileError = {
  code: string;
  message: string;
  details?: string[];
};

/** Body for POST /api/chat */
export type ChatRequest = {
  /** Client-generated UUID; server creates the session on first use. */
  sessionId: string;
  /** User message (description, clarifications, or revision request). */
  message: string;
  /**
   * When the frontend compile step failed, pass the structured error so the
   * model can fix the contract without pasting a full solc dump into `message`.
   */
  compileError?: ChatCompileError;
  /**
   * Connected wallet — when set, the turn is persisted to Neon chat history
   * and prior DB messages hydrate the in-memory AI store.
   */
  walletAddress?: string;
};

/**
 * Public chat response. When readyToCompile is true, the frontend should call
 * POST /api/compile with contractSource + contractName + chainId.
 */
export type ChatResponse = {
  message: string;
  readyToCompile: boolean;
  contractSource?: string;
  contractName?: string;
  chainId?: number;
  summary?: string;
  sessionId: string;
};

/**
 * JSON object the model must return (no sessionId — server attaches it).
 * Same contract fields as ChatResponse minus sessionId.
 */
export type ModelChatJson = {
  message: string;
  readyToCompile: boolean;
  contractSource?: string;
  contractName?: string;
  chainId?: number;
  summary?: string;
};

/** Roles stored in session history (system prompt is not stored). */
export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  role: ChatRole;
  content: string;
  createdAt: number;
};

/** Latest contract that passed server-side gates — used for revisions. */
export type SessionContractSnapshot = {
  contractSource: string;
  contractName: string;
  chainId: number;
  summary?: string;
  updatedAt: number;
};

export type ChatSession = {
  id: string;
  messages: ChatMessage[];
  lastContract?: SessionContractSnapshot;
  createdAt: number;
  updatedAt: number;
};

/** OpenAI-compatible chat message for the provider API. */
export type ProviderMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

/** Defaults for token-efficient history. */
export const AI_SESSION_DEFAULTS = {
  /** Keep only the last N user/assistant turns in the prompt window. */
  maxHistoryMessages: 8,
  /** Evict idle sessions after this many milliseconds (30 minutes). */
  ttlMs: 30 * 60 * 1000,
  /** How often to sweep expired sessions (lazy + periodic). */
  sweepIntervalMs: 5 * 60 * 1000,
} as const;
