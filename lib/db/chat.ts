/**
 * Server-only chat session / message CRUD (Prisma + Neon).
 */

import { getDb } from "@/lib/db";
import { DeploymentsApiError } from "@/lib/db/errors";
import { normalizeAddress } from "@/lib/db/deployments";
import { Prisma, type ChatMessageRole } from "@/lib/generated/prisma";
import type {
  ChatHistoryMessage,
  ChatSessionDetail,
  ChatSessionSummary,
} from "@/lib/chat/types";
import type { SessionContractSnapshot } from "@/lib/ai/types";
import { normalizeSimulationModel } from "@/lib/simulation/parse";
import type { SimulationModel } from "@/lib/simulation/types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value: string, field: string): string {
  const trimmed = value.trim();
  if (!UUID_RE.test(trimmed)) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      `Invalid ${field}: expected a UUID.`,
      400,
      { field },
    );
  }
  return trimmed.toLowerCase();
}

function truncate(text: string, max: number): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

function titleFromMessage(message: string): string {
  return truncate(message, 72) || "New conversation";
}

function previewFromMessage(message: string): string {
  return truncate(message, 120);
}

function mapMessage(row: {
  id: string;
  role: ChatMessageRole;
  content: string;
  createdAt: Date;
}): ChatHistoryMessage {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    createdAt: row.createdAt.getTime(),
  };
}

function parseLastContract(
  value: Prisma.JsonValue | null,
): SessionContractSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.contractSource !== "string" ||
    typeof row.contractName !== "string" ||
    typeof row.chainId !== "number"
  ) {
    return null;
  }
  const snap: SessionContractSnapshot = {
    contractSource: row.contractSource,
    contractName: row.contractName,
    chainId: row.chainId,
    updatedAt:
      typeof row.updatedAt === "number" ? row.updatedAt : Date.now(),
  };
  if (typeof row.summary === "string") {
    snap.summary = row.summary;
  }
  const simulation = normalizeSimulationModel(row.simulation);
  if (simulation) {
    snap.simulation = simulation;
  }
  return snap;
}

function mapSummary(row: {
  id: string;
  title: string;
  preview: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ChatSessionSummary {
  return {
    id: row.id,
    title: row.title,
    preview: row.preview,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  };
}

export async function listChatSessions(input: {
  walletAddress: string;
}): Promise<ChatSessionSummary[]> {
  const walletAddress = normalizeAddress(input.walletAddress, "walletAddress");
  const db = getDb();
  const rows = await db.chatSession.findMany({
    where: { walletAddress },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      title: true,
      preview: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return rows.map(mapSummary);
}

export async function getChatSession(input: {
  sessionId: string;
  walletAddress: string;
}): Promise<ChatSessionDetail> {
  const sessionId = assertUuid(input.sessionId, "sessionId");
  const walletAddress = normalizeAddress(input.walletAddress, "walletAddress");
  const db = getDb();

  const row = await db.chatSession.findUnique({
    where: { id: sessionId },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!row) {
    throw new DeploymentsApiError("NOT_FOUND", "Chat session not found.", 404);
  }
  if (row.walletAddress !== walletAddress) {
    throw new DeploymentsApiError(
      "FORBIDDEN",
      "This chat session belongs to another wallet.",
      403,
    );
  }

  const lastContract = parseLastContract(row.lastContract);
  return {
    ...mapSummary(row),
    messages: row.messages.map(mapMessage),
    lastContract: lastContract
      ? {
          contractSource: lastContract.contractSource,
          contractName: lastContract.contractName,
          chainId: lastContract.chainId,
          ...(lastContract.summary
            ? { summary: lastContract.summary }
            : {}),
          ...(lastContract.simulation
            ? { simulation: lastContract.simulation }
            : {}),
        }
      : null,
  };
}

export async function createChatSession(input: {
  walletAddress: string;
  title?: string;
}): Promise<ChatSessionSummary> {
  const walletAddress = normalizeAddress(input.walletAddress, "walletAddress");
  const title =
    typeof input.title === "string" && input.title.trim()
      ? truncate(input.title, 72)
      : "New conversation";

  const db = getDb();
  const row = await db.chatSession.create({
    data: {
      walletAddress,
      title,
    },
  });
  return mapSummary(row);
}

export async function deleteChatSession(input: {
  sessionId: string;
  walletAddress: string;
}): Promise<void> {
  const sessionId = assertUuid(input.sessionId, "sessionId");
  const walletAddress = normalizeAddress(input.walletAddress, "walletAddress");
  const db = getDb();

  const existing = await db.chatSession.findUnique({
    where: { id: sessionId },
    select: { walletAddress: true },
  });
  if (!existing) {
    throw new DeploymentsApiError("NOT_FOUND", "Chat session not found.", 404);
  }
  if (existing.walletAddress !== walletAddress) {
    throw new DeploymentsApiError(
      "FORBIDDEN",
      "This chat session belongs to another wallet.",
      403,
    );
  }

  await db.chatSession.delete({ where: { id: sessionId } });
}

export type PersistPriorMessage = {
  role: "user" | "assistant";
  content: string;
};

export type PersistChatTurnInput = {
  sessionId: string;
  walletAddress: string;
  userMessage: string;
  assistantMessage: string;
  lastContract?: {
    contractSource: string;
    contractName: string;
    chainId: number;
    summary?: string;
    simulation?: SimulationModel;
  } | null;
  /**
   * When set (edit/retry), replace the session transcript with these kept
   * turns plus the new user/assistant pair instead of appending.
   */
  priorMessages?: PersistPriorMessage[];
  /** Clear lastContract when the cut discarded the ready draft. */
  dropLastContract?: boolean;
};

/**
 * Ensure the session exists for this wallet, then append user + assistant turns.
 * Updates title (first user message) and preview (assistant reply).
 * When priorMessages is provided, rewrites the transcript instead of appending.
 */
export async function persistChatTurn(
  input: PersistChatTurnInput,
): Promise<void> {
  const sessionId = assertUuid(input.sessionId, "sessionId");
  const walletAddress = normalizeAddress(input.walletAddress, "walletAddress");
  const userMessage = input.userMessage.trim();
  const assistantMessage = input.assistantMessage.trim();
  if (!userMessage || !assistantMessage) {
    return;
  }

  const rewrite = input.priorMessages !== undefined;
  const prior = (input.priorMessages ?? [])
    .map((m) => ({
      role: m.role,
      content: m.content.trim(),
    }))
    .filter((m) => m.content.length > 0);

  const db = getDb();
  const existing = await db.chatSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      walletAddress: true,
      title: true,
      _count: { select: { messages: true } },
    },
  });

  if (existing && existing.walletAddress !== walletAddress) {
    throw new DeploymentsApiError(
      "FORBIDDEN",
      "This chat session belongs to another wallet.",
      403,
    );
  }

  const simulation = normalizeSimulationModel(input.lastContract?.simulation);
  const lastContractJson: Prisma.InputJsonValue | undefined =
    input.lastContract && input.lastContract.contractSource
      ? {
          contractSource: input.lastContract.contractSource,
          contractName: input.lastContract.contractName,
          chainId: input.lastContract.chainId,
          ...(input.lastContract.summary
            ? { summary: input.lastContract.summary }
            : {}),
          ...(simulation ? { simulation } : {}),
          updatedAt: Date.now(),
        }
      : undefined;

  const firstUser =
    prior.find((m) => m.role === "user")?.content ?? userMessage;

  if (!existing) {
    // Neon HTTP adapter does not support nested writes (they use $transaction).
    await db.chatSession.create({
      data: {
        id: sessionId,
        walletAddress,
        title: titleFromMessage(firstUser),
        preview: previewFromMessage(assistantMessage),
        ...(lastContractJson !== undefined
          ? { lastContract: lastContractJson }
          : {}),
        ...(input.dropLastContract && lastContractJson === undefined
          ? { lastContract: Prisma.JsonNull }
          : {}),
      },
    });
    await db.chatMessage.createMany({
      data: [
        ...prior.map((m) => ({
          sessionId,
          role: m.role,
          content: m.content,
        })),
        { sessionId, role: "user" as const, content: userMessage },
        { sessionId, role: "assistant" as const, content: assistantMessage },
      ],
    });
    return;
  }

  if (rewrite) {
    // Neon HTTP adapter does not support interactive/$transaction — sequential writes.
    await db.chatMessage.deleteMany({ where: { sessionId } });
    await db.chatMessage.createMany({
      data: [
        ...prior.map((m) => ({
          sessionId,
          role: m.role,
          content: m.content,
        })),
        { sessionId, role: "user" as const, content: userMessage },
        { sessionId, role: "assistant" as const, content: assistantMessage },
      ],
    });
    await db.chatSession.update({
      where: { id: sessionId },
      data: {
        title: titleFromMessage(firstUser),
        preview: previewFromMessage(assistantMessage),
        ...(lastContractJson !== undefined
          ? { lastContract: lastContractJson }
          : input.dropLastContract
            ? { lastContract: Prisma.JsonNull }
            : {}),
      },
    });
    return;
  }

  const isFirstTurn = existing._count.messages === 0;
  // Neon HTTP adapter does not support interactive/$transaction — sequential writes.
  await db.chatMessage.createMany({
    data: [
      { sessionId, role: "user", content: userMessage },
      { sessionId, role: "assistant", content: assistantMessage },
    ],
  });
  await db.chatSession.update({
    where: { id: sessionId },
    data: {
      preview: previewFromMessage(assistantMessage),
      ...(isFirstTurn || existing.title === "New conversation"
        ? { title: titleFromMessage(userMessage) }
        : {}),
      ...(lastContractJson !== undefined
        ? { lastContract: lastContractJson }
        : {}),
    },
  });
}

/**
 * Load DB history into the in-memory AI session store for continuity.
 * No-ops when the session is not in Neon yet (first turn).
 */
export async function hydrateMemoryStoreFromDb(input: {
  sessionId: string;
  walletAddress: string;
}): Promise<void> {
  let detail: ChatSessionDetail;
  try {
    detail = await getChatSession(input);
  } catch (error) {
    if (error instanceof DeploymentsApiError && error.code === "NOT_FOUND") {
      return;
    }
    throw error;
  }

  const { getChatSessionStore } = await import("@/lib/ai/session-store");
  const store = getChatSessionStore();

  // Reset in-memory session then replay durable messages.
  const mem = store.getOrCreate(detail.id);
  mem.messages = [];
  for (const m of detail.messages) {
    if (m.role === "user" || m.role === "assistant") {
      store.appendMessage(detail.id, m.role, m.content);
    }
  }
  if (detail.lastContract) {
    store.setLastContract(detail.id, {
      contractSource: detail.lastContract.contractSource,
      contractName: detail.lastContract.contractName,
      chainId: detail.lastContract.chainId,
      ...(detail.lastContract.summary
        ? { summary: detail.lastContract.summary }
        : {}),
      ...(detail.lastContract.simulation
        ? { simulation: detail.lastContract.simulation }
        : {}),
    });
  }
}
