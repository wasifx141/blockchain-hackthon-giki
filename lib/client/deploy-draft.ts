/**
 * SessionStorage handoff between /chat → /deploy (and compile-error → /chat).
 * Not durable across browsers; fine for single-tab hackathon flow.
 */

import type { ChatCompileError } from "@/lib/ai/types";
import type { CreateDeploymentRequest } from "@/lib/client/deployments-api";
import type { SimulationModel } from "@/lib/simulation/types";
import { normalizeSimulationModel } from "@/lib/simulation/parse";

export const DEPLOY_DRAFT_STORAGE_KEY = "chainpilot.deployDraft.v1";
export const CHAT_SESSION_STORAGE_KEY = "chainpilot.chatSessionId.v1";
export const PENDING_COMPILE_ERROR_KEY = "chainpilot.pendingCompileError.v1";
export const PENDING_REQUIREMENTS_KEY = "chainpilot.pendingRequirements.v1";
/** Confirmed on-chain deploy whose database row has not been saved yet. */
export const UNSAVED_DEPLOY_KEY = "chainpilot.unsavedDeploy.v1";

export type DeployDraft = {
  contractSource: string;
  contractName: string;
  chainId: number;
  summary?: string;
  /** AI walkthrough model for pre-deploy /simulate preview. */
  simulation?: SimulationModel;
  /** Chat session that produced this draft (optional). */
  sessionId?: string;
  /**
   * When set, this draft is a cross-chain conversion from an existing
   * deployment; POST /api/deployments stores the lineage.
   */
  originalDeploymentId?: string;
  /** When true, deploy UI should keep target chain locked to draft.chainId. */
  conversionLocked?: boolean;
  /** Last constructor arg strings entered on /deploy (survives remount). */
  constructorArgs?: string[];
  updatedAt: number;
};

const CONSTRUCTOR_ARGS_KEY = "chainpilot.constructorArgs.v1";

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

/** Restore a known session id (e.g. from History). */
export function setChatSessionId(id: string): void {
  const trimmed = id.trim();
  if (!trimmed) return;
  if (canUseStorage()) {
    sessionStorage.setItem(CHAT_SESSION_STORAGE_KEY, trimmed);
  }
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
    const draft: DeployDraft = {
      contractSource: parsed.contractSource,
      contractName: parsed.contractName,
      chainId: parsed.chainId,
      updatedAt:
        typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
    if (typeof parsed.summary === "string") {
      draft.summary = parsed.summary;
    }
    const simulation = normalizeSimulationModel(parsed.simulation);
    if (simulation) {
      draft.simulation = simulation;
    }
    if (typeof parsed.sessionId === "string") {
      draft.sessionId = parsed.sessionId;
    }
    if (typeof parsed.originalDeploymentId === "string") {
      draft.originalDeploymentId = parsed.originalDeploymentId;
    }
    if (parsed.conversionLocked === true) {
      draft.conversionLocked = true;
    }
    if (
      Array.isArray(parsed.constructorArgs) &&
      parsed.constructorArgs.every((v) => typeof v === "string")
    ) {
      draft.constructorArgs = parsed.constructorArgs as string[];
    }
    return draft;
  } catch {
    return null;
  }
}

/**
 * Persist constructor field values keyed by contract+chain so recompile
 * and remounts don't force the user to re-type addresses.
 */
export function saveConstructorArgs(
  key: { contractName: string; chainId: number },
  args: string[],
): void {
  if (!canUseStorage()) return;
  try {
    const raw = sessionStorage.getItem(CONSTRUCTOR_ARGS_KEY);
    const map =
      raw && typeof raw === "string"
        ? (JSON.parse(raw) as Record<string, string[]>)
        : {};
    const id = `${key.chainId}:${key.contractName.trim()}`;
    map[id] = args;
    sessionStorage.setItem(CONSTRUCTOR_ARGS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota / parse errors
  }
}

export function loadConstructorArgs(key: {
  contractName: string;
  chainId: number;
}): string[] | null {
  if (!canUseStorage()) return null;
  try {
    const raw = sessionStorage.getItem(CONSTRUCTOR_ARGS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, unknown>;
    const id = `${key.chainId}:${key.contractName.trim()}`;
    const value = map[id];
    if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) {
      return null;
    }
    return value as string[];
  } catch {
    return null;
  }
}

function isUnsavedDeploy(value: unknown): value is CreateDeploymentRequest {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<CreateDeploymentRequest>;
  return (
    typeof row.walletAddress === "string" &&
    typeof row.contractAddress === "string" &&
    typeof row.contractName === "string" &&
    typeof row.chainId === "number" &&
    typeof row.txHash === "string" &&
    Array.isArray(row.abi)
  );
}

/** Keep a confirmed deploy so a failed database save can be retried without a new fee. */
export function saveUnsavedDeploy(body: CreateDeploymentRequest): void {
  if (!canUseStorage()) return;
  sessionStorage.setItem(UNSAVED_DEPLOY_KEY, JSON.stringify(body));
}

export function loadUnsavedDeploy(): CreateDeploymentRequest | null {
  if (!canUseStorage()) return null;
  const raw = sessionStorage.getItem(UNSAVED_DEPLOY_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return isUnsavedDeploy(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function clearUnsavedDeploy(): void {
  if (canUseStorage()) {
    sessionStorage.removeItem(UNSAVED_DEPLOY_KEY);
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
      contractSource:
        typeof parsed.contractSource === "string"
          ? parsed.contractSource
          : undefined,
      contractName:
        typeof parsed.contractName === "string"
          ? parsed.contractName
          : undefined,
      chainId:
        typeof parsed.chainId === "number" ? parsed.chainId : undefined,
    };
  } catch {
    return null;
  }
}

/** Stash external-LLM requirements text for /chat auto-send. */
export function savePendingRequirements(text: string): void {
  const trimmed = text.trim();
  if (!trimmed || !canUseStorage()) {
    return;
  }
  sessionStorage.setItem(PENDING_REQUIREMENTS_KEY, trimmed);
}

/** Read and clear pending requirements (dashboard → chat handoff). */
export function consumePendingRequirements(): string | null {
  if (!canUseStorage()) {
    return null;
  }
  const raw = sessionStorage.getItem(PENDING_REQUIREMENTS_KEY);
  if (!raw) {
    return null;
  }
  sessionStorage.removeItem(PENDING_REQUIREMENTS_KEY);
  const trimmed = raw.trim();
  return trimmed || null;
}

/** Prefix used when sending external requirements into chat. */
export function formatRequirementsChatMessage(requirements: string): string {
  return [
    "Here are my finalized contract requirements from an external LLM:",
    "",
    requirements.trim(),
    "",
    "Please generate the ChainPilot contract from these requirements. Do not re-ask facts that are already answered; only ask about fields still marked TBD.",
  ].join("\n");
}
