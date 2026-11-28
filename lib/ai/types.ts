/**
 * Types for the ChainPilot AI chat / contract-generation layer (Phase 4).
 * Keep the public chat response stable — the frontend and compile pipeline depend on it.
 */

import type { SimulationModel } from "@/lib/simulation/types";

/** Optional compile-failure feedback from a prior POST /api/compile attempt. */
export type ChatCompileError = {
  code: string;
  message: string;
  details?: string[];
  /** Full Solidity the user was trying to deploy. */
  contractSource?: string;
  contractName?: string;
  chainId?: number;
};

/** Prior user/assistant turns kept when editing or retrying a message. */
export type ChatPriorMessage = {
  role: ChatRole;
  content: string;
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
  /**
   * When editing or retrying, the client sends the kept transcript so the
   * server replaces history instead of appending a duplicate turn.
   * Only user/assistant turns; system/error UI lines are omitted.
   */
  priorMessages?: ChatPriorMessage[];
  /**
   * When true (edit/retry that cuts before the ready contract), clear
   * lastContract so the model does not revise a discarded draft.
   * Wins over restoredLastContract.
   */
  dropLastContract?: boolean;
  /**
   * Server-side only (MCP generate). Replaces the in-memory contract snapshot
   * before this turn so a restarted process still revises the saved draft.
   * Not accepted on the public POST /api/chat body.
   */
  restoredLastContract?: Omit<SessionContractSnapshot, "updatedAt">;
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
  /** Animated walkthrough for /simulate; soft-fail if model omits it. */
  simulation?: SimulationModel;
  sessionId: string;
  /**
   * When the client sent walletAddress: true if Neon history was saved,
   * false if persistence failed (chat reply still succeeded).
   */
  historySaved?: boolean;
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
  simulation?: SimulationModel;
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
  simulation?: SimulationModel;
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
