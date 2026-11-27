/**
 * SessionStorage handoff between /chat → /deploy (and compile-error → /chat).
 * Not durable across browsers; fine for single-tab hackathon flow.
 */

import type { ChatCompileError } from "@/lib/ai/types";

export const DEPLOY_DRAFT_STORAGE_KEY = "chainpilot.deployDraft.v1";
export const CHAT_SESSION_STORAGE_KEY = "chainpilot.chatSessionId.v1";
export const PENDING_COMPILE_ERROR_KEY = "chainpilot.pendingCompileError.v1";

export type DeployDraft = {
  contractSource: string;
  contractName: string;
  chainId: number;
  summary?: string;
  /** Chat session that produced this draft (optional). */
  sessionId?: string;
  updatedAt: number;
};

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof sessionStorage !== "undefined";
}

export function getOrCreateChatSessionId(): string {
  if (!canUseStorage()) {
    return crypto.randomUUID();
  }
  const existing = sessionStorage.getItem(CHAT_SESSION_STORAGE_KEY)?.trim();
  if (existing) {
    return existing;
  }
  const id = crypto.randomUUID();
  sessionStorage.setItem(CHAT_SESSION_STORAGE_KEY, id);
  return id;
}

export function resetChatSessionId(): string {
  const id = crypto.randomUUID();
  if (canUseStorage()) {
    sessionStorage.setItem(CHAT_SESSION_STORAGE_KEY, id);
  }
  return id;
}

export function saveDeployDraft(
  draft: Omit<DeployDraft, "updatedAt">,
): DeployDraft {
  const full: DeployDraft = {
    ...draft,
    updatedAt: Date.now(),
  };
  if (canUseStorage()) {
    sessionStorage.setItem(DEPLOY_DRAFT_STORAGE_KEY, JSON.stringify(full));
  }
  return full;
}

export function loadDeployDraft(): DeployDraft | null {
  if (!canUseStorage()) {
    return null;
  }
  const raw = sessionStorage.getItem(DEPLOY_DRAFT_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<DeployDraft>;
    if (
      typeof parsed.contractSource !== "string" ||
      typeof parsed.contractName !== "string" ||
      typeof parsed.chainId !== "number"
    ) {
      return null;
    }
    return {
      contractSource: parsed.contractSource,
      contractName: parsed.contractName,
      chainId: parsed.chainId,
      summary:
        typeof parsed.summary === "string" ? parsed.summary : undefined,
      sessionId:
        typeof parsed.sessionId === "string" ? parsed.sessionId : undefined,
      updatedAt:
        typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearDeployDraft(): void {
  if (canUseStorage()) {
    sessionStorage.removeItem(DEPLOY_DRAFT_STORAGE_KEY);
  }
}

export function savePendingCompileError(error: ChatCompileError): void {
  if (canUseStorage()) {
    sessionStorage.setItem(PENDING_COMPILE_ERROR_KEY, JSON.stringify(error));
  }
}

export function consumePendingCompileError(): ChatCompileError | null {
  if (!canUseStorage()) {
    return null;
  }
  const raw = sessionStorage.getItem(PENDING_COMPILE_ERROR_KEY);
  if (!raw) {
    return null;
  }
  sessionStorage.removeItem(PENDING_COMPILE_ERROR_KEY);
  try {
    const parsed = JSON.parse(raw) as Partial<ChatCompileError>;
    if (
      typeof parsed.code !== "string" ||
      typeof parsed.message !== "string"
    ) {
      return null;
    }
    return {
      code: parsed.code,
      message: parsed.message,
      details: Array.isArray(parsed.details)
        ? parsed.details.filter((d): d is string => typeof d === "string")
        : undefined,
    };
  } catch {
    return null;
  }
}
