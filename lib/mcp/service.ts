/**
 * MCP draft sessions: generate, compile, approve, and read status.
 * Chat turns call runChat with the saved transcript and last contract so a
 * restarted server still remembers the conversation.
 */

import { getChatSessionStore, runChat } from "@/lib/ai";
import type { ChatCompileError, SessionContractSnapshot } from "@/lib/ai/types";
import { getSupportedChain } from "@/lib/chains";
import { getDb } from "@/lib/db";
import { createDeployment, getDeploymentRecord } from "@/lib/db/deployments";
import { DeploymentsApiError } from "@/lib/db/errors";
import { parseConstructorArgs } from "@/lib/deploy/preflight";
import type { DeploymentRecord } from "@/lib/deployments/types";
import { buildIntegrationPack } from "@/lib/integration/build-integration-pack";
import {
  McpPrepStatus,
  Prisma,
  type McpApiKey,
  type McpPrepSession,
} from "@/lib/generated/prisma";
import {
  APPROVAL_TTL_MS,
  TURN_LOCK_MS,
  approvalUrlForToken,
  generateApiKey,
  generateApprovalToken,
  hashSecret,
  mcpKeyCreationEnabled,
} from "@/lib/mcp/crypto";
import { invalidBodyResult, result } from "@/lib/mcp/http";
import {
  alreadyDeployedSession,
  approvalConflict,
  compileFailedRetryLeft,
  compileFailedRetryUsed,
  confirmDeployMissingKey,
  confirmDeployNeedsAgreement,
  confirmDeployNeedsMainnetAck,
  deploymentMissing,
  emptyRequest,
  envelope,
  expiredLink,
  firstCompilerLine,
  unexpected,
  keyCreated,
  keyCreationDisabled,
  keyRevoked,
  looksLikeChainRefusal,
  needsDetail,
  newDraftAfterDeploy,
  noStoredCompileError,
  nothingToCompile,
  packBeforeDeploy,
  prepareBeforeCompile,
  readyToCompile,
  rejectedApiKey,
  sessionNotFound,
  supportedChainChoices,
  turnAlreadyRunning,
  unsupportedChain,
  waitingForSignature,
} from "@/lib/mcp/messages";
import { deployWithServerKey } from "@/lib/mcp/server-deploy";
import {
  compileSuccessStatus,
  decideComplete,
  decidePrepare,
  decidePrepRead,
} from "@/lib/mcp/transitions";
import type { McpEnvelope, McpPrepStatusName, McpRouteResult } from "@/lib/mcp/types";
import { isPipelineError } from "@/lib/pipeline/errors";
import type { Abi, ConstructorInput, DeployHints } from "@/lib/pipeline/types";
import { runCompilePipeline } from "@/lib/pipeline/run-compile-pipeline";
import { normalizeSimulationModel } from "@/lib/simulation/parse";
import type { Hex } from "viem";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AuthOk = { ok: true; key: McpApiKey };
type AuthNo = { ok: false; result: McpRouteResult };

function asStatus(value: string): McpPrepStatusName {
  if (
    value === "drafting" ||
    value === "needs_input" ||
    value === "compiled" ||
    value === "awaiting_approval" ||
    value === "opened" ||
    value === "deployed" ||
    value === "expired" ||
    value === "failed"
  ) {
    return value;
  }
  return "failed";
}

function asCompileError(value: unknown): ChatCompileError | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.code !== "string" || !row.code.trim()) return null;
  if (typeof row.message !== "string" || !row.message.trim()) return null;
  const error: ChatCompileError = {
    code: row.code.trim(),
    message: row.message.trim(),
  };
  if (Array.isArray(row.details)) {
    error.details = row.details
      .filter((item): item is string => typeof item === "string")
      .slice(0, 12);
  }
  if (typeof row.contractSource === "string" && row.contractSource.trim()) {
    error.contractSource = row.contractSource;
  }
  if (typeof row.contractName === "string" && row.contractName.trim()) {
    error.contractName = row.contractName.trim();
  }
  if (typeof row.chainId === "number" && Number.isInteger(row.chainId)) {
    error.chainId = row.chainId;
  }
  return error;
}

function asWarnings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function asDeployHints(value: unknown): DeployHints | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.requiresConstructorArgs !== "boolean") return null;
  if (!Array.isArray(row.constructorInputs)) return null;
  return row as unknown as DeployHints;
}

function snapshotFromSession(
  session: McpPrepSession,
): Omit<SessionContractSnapshot, "updatedAt"> | undefined {
  if (!session.source?.trim() || !session.contractName?.trim()) return undefined;
  if (typeof session.chainId !== "number") return undefined;
  const simulation = normalizeSimulationModel(session.simulation);
  return {
    contractSource: session.source,
    contractName: session.contractName,
    chainId: session.chainId,
    ...(session.summary?.trim() ? { summary: session.summary.trim() } : {}),
    ...(simulation ? { simulation } : {}),
  };
}

function chainLabel(chainId: number | null | undefined): string | undefined {
  if (typeof chainId !== "number") return undefined;
  return getSupportedChain(chainId)?.name;
}

function explorerTx(record: DeploymentRecord): string | undefined {
  const chain = getSupportedChain(record.chainId);
  if (!chain) return undefined;
  return `${chain.explorer.url}/tx/${record.txHash}`;
}

function deploymentData(record: DeploymentRecord): Record<string, unknown> {
  return {
    id: record.id,
    address: record.address,
    txHash: record.txHash,
    chainId: record.chainId,
    contractName: record.contractName,
    explorerUrl: explorerTx(record) ?? null,
  };
}

function turnIsLocked(session: McpPrepSession, now = Date.now()): boolean {
  if (!session.turnLock) return false;
  return now - session.turnLock.getTime() < TURN_LOCK_MS;
}

function sessionHasCompile(session: McpPrepSession): boolean {
  if (session.deployHints == null) return false;
  const status = asStatus(session.status);
  return (
    status === "compiled" ||
    status === "awaiting_approval" ||
    status === "opened" ||
    status === "expired"
  );
}

function liveApprovalUrl(session: McpPrepSession, now = new Date()): string | undefined {
  if (!session.approvalToken || !session.approvalExpiresAt) return undefined;
  if (session.approvalExpiresAt.getTime() <= now.getTime()) return undefined;
  if (asStatus(session.status) === "deployed") return undefined;
  return approvalUrlForToken(session.approvalToken);
}

async function requireApiKey(request: Request): Promise<AuthOk | AuthNo> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  const token = match?.[1];
  if (!token || !token.startsWith("ac_") || token.length < 20) {
    return { ok: false, result: result(401, rejectedApiKey()) };
  }
  const key = await getDb().mcpApiKey.findUnique({
    where: { keyHash: hashSecret(token) },
  });
  if (!key || key.revokedAt) {
    return { ok: false, result: result(401, rejectedApiKey()) };
  }
  await getDb().mcpApiKey.update({
    where: { id: key.id },
    data: { lastUsedAt: new Date() },
  });
  return { ok: true, key };
}

async function ownedSession(
  apiKeyId: string,
  sessionId: string,
): Promise<McpPrepSession | null> {
  if (!UUID_RE.test(sessionId)) return null;
  return getDb().mcpPrepSession.findFirst({
    where: { id: sessionId, apiKeyId },
  });
}

async function claimTurn(sessionId: string, apiKeyId: string): Promise<"ok" | "busy" | "missing"> {
  const cutoff = new Date(Date.now() - TURN_LOCK_MS);
  const claimed = await getDb().mcpPrepSession.updateMany({
    where: {
      id: sessionId,
      apiKeyId,
      OR: [{ turnLock: null }, { turnLock: { lt: cutoff } }],
    },
    data: { turnLock: new Date() },
  });
  if (claimed.count === 1) return "ok";
  const exists = await getDb().mcpPrepSession.findFirst({
    where: { id: sessionId, apiKeyId },
    select: { id: true },
  });
  return exists ? "busy" : "missing";
}

async function releaseTurn(sessionId: string): Promise<void> {
  try {
    await getDb().mcpPrepSession.update({
      where: { id: sessionId },
      data: { turnLock: null },
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        scope: "mcp",
        route: "turn-lock",
        httpStatus: 500,
        code: name,
      }),
    );
  }
}

async function persistTranscript(sessionId: string): Promise<void> {
  const history = getChatSessionStore().getTrimmedHistory(sessionId);
  const db = getDb();
  await db.mcpChatMessage.deleteMany({ where: { sessionId } });
  if (history.length === 0) return;
  const base = Date.now();
  await db.mcpChatMessage.createMany({
    data: history.map((message, index) => ({
      sessionId,
      role: message.role,
      content: message.content,
      createdAt: new Date(base + index),
    })),
  });
}

function cleanLabel(value: unknown): string {
  if (typeof value !== "string") return "Cursor";
  const trimmed = value.trim().slice(0, 80);
  return trimmed || "Cursor";
}

export async function mintApiKey(
  request: Request,
  userId: string,
): Promise<McpRouteResult> {
  if (!mcpKeyCreationEnabled()) {
    return result(403, keyCreationDisabled());
  }
  let label = "Cursor";
  const text = await request.text();
  if (text.trim()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return invalidBodyResult("The body is not valid JSON.");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return invalidBodyResult("The body must be a JSON object.");
    }
    label = cleanLabel((parsed as Record<string, unknown>).label);
  }
  const minted = generateApiKey();
  const row = await getDb().mcpApiKey.create({
    data: {
      userId,
      label,
      keyPrefix: minted.prefix,
      keyHash: minted.hash,
    },
  });
  const body = keyCreated(minted.prefix);
  return result(200, {
    ...body,
    data: {
      id: row.id,
      label: row.label,
      keyPrefix: minted.prefix,
      apiKey: minted.plaintext,
    },
  });
}

/** Prefixes only. The plaintext key is never listed. Scoped to userId. */
export async function listApiKeys(userId: string): Promise<McpRouteResult> {
  const rows = await getDb().mcpApiKey.findMany({
    where: { userId, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      label: true,
      keyPrefix: true,
      createdAt: true,
      lastUsedAt: true,
    },
  });
  const count = rows.length;
  const userMessage =
    count === 0
      ? "No active MCP API keys yet. Generate one to connect Cursor."
      : count === 1
        ? "You have 1 active MCP API key. Only the prefix is shown."
        : `You have ${count} active MCP API keys. Only the prefix is shown.`;
  return result(
    200,
    envelope({
      status: "ok",
      userMessage,
      nextStep:
        "Generate a key in Settings when you need a new one. Copy it immediately.",
      data: {
        keys: rows.map((row) => ({
          id: row.id,
          label: row.label,
          keyPrefix: row.keyPrefix,
          createdAt: row.createdAt.toISOString(),
          lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
        })),
      },
    }),
  );
}

export async function revokeApiKeyById(
  id: string,
  userId: string,
): Promise<McpRouteResult> {
  if (!UUID_RE.test(id)) {
    return invalidBodyResult("That key id is not a valid UUID.");
  }
  const updated = await getDb().mcpApiKey.updateMany({
    where: { id, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (updated.count === 0) {
    const existing = await getDb().mcpApiKey.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return result(
        404,
        envelope({
          status: "failed",
          userMessage: "I couldn’t find that API key.",
          nextStep: "Refresh Settings and try again.",
        }),
      );
    }
    return result(200, keyRevoked());
  }
  return result(200, keyRevoked());
}

export async function listSupportedChains(request: Request): Promise<McpRouteResult> {
  const auth = await requireApiKey(request);
  if (!auth.ok) return auth.result;
  const chains = supportedChainChoices();
  const lines = chains.map((chain) => {
    const kind = chain.isTestnet ? "testnet" : "mainnet";
    const warning = chain.warning ? ` ${chain.warning}` : "";
    return `- ${chain.name} (${chain.id}, ${kind}).${warning}`;
  });
  return result(
    200,
    envelope({
      status: "ok",
      userMessage: `AvaCore can prepare a deployment on these networks:\n${lines.join("\n")}\nFuji is the usual testnet.`,
      nextStep:
        "If the user has not chosen a network, ask them to pick one, then call generate_contract.",
      data: { chains },
    }),
  );
}

export async function revokeCurrentKey(request: Request): Promise<McpRouteResult> {
  const auth = await requireApiKey(request);
  if (!auth.ok) return auth.result;
  await getDb().mcpApiKey.update({
    where: { id: auth.key.id },
    data: { revokedAt: new Date() },
  });
  return result(200, keyRevoked());
}

function prefixFork(body: McpEnvelope, forked: boolean): McpEnvelope {
  if (!forked) return body;
  if (body.status === "needs_input") {
    return newDraftAfterDeploy(body.sessionId ?? "", body.userMessage);
  }
  return {
    ...body,
    userMessage: `The previous session is already deployed, so this is a new draft. ${body.userMessage}`,
  };
}

export async function generateContract(request: Request): Promise<McpRouteResult> {
  const auth = await requireApiKey(request);
  if (!auth.ok) return auth.result;

  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return invalidBodyResult("The body is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return invalidBodyResult("The body must be a JSON object.");
  }
  const body = parsed as Record<string, unknown>;
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const retryCompile = body.retryCompile === true;
  const requestedId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";

  if (!message) {
    return result(200, emptyRequest(UUID_RE.test(requestedId) ? requestedId : undefined));
  }
  if (requestedId && !UUID_RE.test(requestedId)) {
    return invalidBodyResult("sessionId must be a UUID.");
  }

  let session: McpPrepSession;
  let forked = false;

  if (!requestedId) {
    session = await getDb().mcpPrepSession.create({
      data: {
        apiKeyId: auth.key.id,
        status: McpPrepStatus.drafting,
        turnLock: new Date(),
      },
    });
  } else {
    const existing = await ownedSession(auth.key.id, requestedId);
    if (!existing) return result(404, sessionNotFound());
    if (existing.status === McpPrepStatus.deployed) {
      if (retryCompile) {
        return result(200, alreadyDeployedSession(existing.id));
      }
      session = await getDb().mcpPrepSession.create({
        data: {
          apiKeyId: auth.key.id,
          status: McpPrepStatus.drafting,
          turnLock: new Date(),
        },
      });
      forked = true;
    } else {
      const claim = await claimTurn(existing.id, auth.key.id);
      if (claim === "busy") return result(409, turnAlreadyRunning(existing.id));
      if (claim === "missing") return result(404, sessionNotFound());
      session = existing;
    }
  }

  try {
    if (retryCompile && session.compileFixUsed) {
      const stored = asCompileError(session.lastError);
      const line = firstCompilerLine({
        message: stored?.message ?? "The compiler returned an error.",
        details: stored?.details,
      });
      return result(200, compileFailedRetryUsed(session.id, line));
    }
    if (retryCompile && !asCompileError(session.lastError)) {
      return result(200, noStoredCompileError(session.id));
    }

    const priorRows = await getDb().mcpChatMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: "asc" },
    });
    const priorMessages = priorRows
      .filter((row) => row.role === "user" || row.role === "assistant")
      .map((row) => ({
        role: row.role as "user" | "assistant",
        content: row.content,
      }));
    const snapshot = snapshotFromSession(session);
    const compileError = retryCompile
      ? (asCompileError(session.lastError) ?? undefined)
      : undefined;

    const response = await runChat({
      sessionId: session.id,
      message,
      priorMessages,
      ...(snapshot ? { restoredLastContract: snapshot } : {}),
      ...(compileError ? { compileError } : {}),
    });

    await persistTranscript(session.id);

    const simulation = normalizeSimulationModel(response.simulation);
    if (
      response.readyToCompile &&
      response.contractSource &&
      response.contractName &&
      typeof response.chainId === "number"
    ) {
      await getDb().mcpPrepSession.update({
        where: { id: session.id },
        data: {
          status: McpPrepStatus.drafting,
          source: response.contractSource,
          contractName: response.contractName,
          chainId: response.chainId,
          summary: response.summary?.trim() || null,
          simulation: simulation
            ? (simulation as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          warnings: Prisma.DbNull,
          deployHints: Prisma.DbNull,
          compileFixUsed: false,
          lastError: Prisma.DbNull,
          approvalToken: null,
          approvalTokenHash: null,
          approvalExpiresAt: null,
          openedAt: null,
        },
      });
      const chainName = chainLabel(response.chainId);
      return result(
        200,
        prefixFork(
          readyToCompile({
            sessionId: session.id,
            modelMessage: response.message,
            hasSimulation: Boolean(simulation),
            data: {
              contractName: response.contractName,
              chainId: response.chainId,
              ...(chainName ? { chainName } : {}),
              ...(response.summary ? { summary: response.summary } : {}),
              simulation: simulation ?? null,
              hasSimulation: Boolean(simulation),
            },
          }),
          forked,
        ),
      );
    }

    await getDb().mcpPrepSession.update({
      where: { id: session.id },
      data: {
        status: McpPrepStatus.needs_input,
        ...(retryCompile ? { compileFixUsed: true } : {}),
      },
    });

    if (looksLikeChainRefusal(response.message)) {
      return result(200, prefixFork(unsupportedChain(session.id), forked));
    }
    return result(200, prefixFork(needsDetail(session.id, response.message), forked));
  } finally {
    await releaseTurn(session.id);
  }
}

export async function compileContract(request: Request): Promise<McpRouteResult> {
  const auth = await requireApiKey(request);
  if (!auth.ok) return auth.result;
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return invalidBodyResult("The body is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return invalidBodyResult("The body must be a JSON object.");
  }
  const sessionId = (parsed as Record<string, unknown>).sessionId;
  if (typeof sessionId !== "string" || !UUID_RE.test(sessionId.trim())) {
    return invalidBodyResult("sessionId must be a UUID.");
  }
  const session = await ownedSession(auth.key.id, sessionId.trim());
  if (!session) return result(404, sessionNotFound());
  if (session.status === McpPrepStatus.deployed) {
    return result(200, alreadyDeployedSession(session.id));
  }
  if (turnIsLocked(session)) {
    return result(409, turnAlreadyRunning(session.id));
  }
  if (!session.source?.trim() || !session.contractName?.trim() || session.chainId == null) {
    return result(200, nothingToCompile(session.id));
  }

  try {
    const compiled = runCompilePipeline({
      source: session.source,
      contractName: session.contractName,
      chainId: session.chainId,
    });
    const nextStatus = compileSuccessStatus(asStatus(session.status));
    await getDb().mcpPrepSession.update({
      where: { id: session.id },
      data: {
        status: nextStatus as McpPrepStatus,
        warnings: compiled.warnings as unknown as Prisma.InputJsonValue,
        deployHints: compiled.deployHints as unknown as Prisma.InputJsonValue,
        compileFixUsed: false,
        lastError: Prisma.DbNull,
      },
    });
    const chainName = chainLabel(session.chainId) ?? `chain ${session.chainId}`;
    const keptApproval =
      nextStatus === "awaiting_approval" || nextStatus === "opened";
    return result(
      200,
      envelope({
        status: "ok",
        sessionId: session.id,
        userMessage: keptApproval
          ? `Compiled ${session.contractName} for ${chainName} again. Your approval link is unchanged.`
          : `${session.contractName} compiled for ${chainName}.`,
        nextStep: keptApproval
          ? "Show a short summary. Prefer confirm_and_deploy after the user agrees in chat. prepare_deployment is optional for a browser wallet link."
          : "Show a short summary and ask them to reply yes to deploy. When they agree, call confirm_and_deploy with confirmed=true. Do not open a browser unless they ask.",
        data: {
          contractName: session.contractName,
          chainId: session.chainId,
          chainName,
          warnings: compiled.warnings,
          constructorInputs: compiled.deployHints.constructorInputs,
          requiresConstructorArgs: compiled.deployHints.requiresConstructorArgs,
        },
      }),
    );
  } catch (error) {
    if (!isPipelineError(error)) throw error;
    const line = firstCompilerLine({
      message: error.message,
      details: error.details,
    });
    const keepLink =
      session.status === McpPrepStatus.awaiting_approval ||
      session.status === McpPrepStatus.opened;
    await getDb().mcpPrepSession.update({
      where: { id: session.id },
      data: {
        ...(keepLink ? {} : { status: McpPrepStatus.failed }),
        warnings: Prisma.DbNull,
        deployHints: Prisma.DbNull,
        lastError: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details.slice(0, 12) } : {}),
          contractSource: session.source,
          contractName: session.contractName,
          chainId: session.chainId,
        } as Prisma.InputJsonValue,
      },
    });
    const body = session.compileFixUsed
      ? compileFailedRetryUsed(session.id, line)
      : compileFailedRetryLeft(session.id, line);
    return result(200, body);
  }
}

export async function prepareDeployment(request: Request): Promise<McpRouteResult> {
  const auth = await requireApiKey(request);
  if (!auth.ok) return auth.result;
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return invalidBodyResult("The body is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return invalidBodyResult("The body must be a JSON object.");
  }
  const sessionId = (parsed as Record<string, unknown>).sessionId;
  if (typeof sessionId !== "string" || !UUID_RE.test(sessionId.trim())) {
    return invalidBodyResult("sessionId must be a UUID.");
  }
  const session = await ownedSession(auth.key.id, sessionId.trim());
  if (!session) return result(404, sessionNotFound());
  if (turnIsLocked(session)) {
    return result(409, turnAlreadyRunning(session.id));
  }

  const now = new Date();
  const decision = decidePrepare({
    status: asStatus(session.status),
    hasCompile: sessionHasCompile(session),
    hasToken: Boolean(session.approvalToken),
    expiresAt: session.approvalExpiresAt,
    now,
  });

  if (decision.action === "already_deployed") {
    return deployedStatusResult(session, auth.key.userId);
  }
  if (decision.action === "not_compiled") {
    return result(200, prepareBeforeCompile(session.id));
  }

  let token = session.approvalToken;
  let expiresAt = session.approvalExpiresAt;
  if (decision.action === "mint" || !token || !expiresAt) {
    const minted = generateApprovalToken();
    expiresAt = new Date(now.getTime() + APPROVAL_TTL_MS);
    token = minted.token;
    await getDb().mcpPrepSession.update({
      where: { id: session.id },
      data: {
        status: McpPrepStatus.awaiting_approval,
        approvalToken: minted.token,
        approvalTokenHash: minted.hash,
        approvalExpiresAt: expiresAt,
        openedAt: null,
      },
    });
  }

  if (!token || !expiresAt) {
    const body = unexpected();
    return result(500, { ...body, sessionId: session.id });
  }
  const url = approvalUrlForToken(token);
  const hints = asDeployHints(session.deployHints);
  const simulation = normalizeSimulationModel(session.simulation);
  const chainName = chainLabel(session.chainId);
  const waiting = waitingForSignature(session.id, url);
  return result(200, {
    ...waiting,
    data: {
      ...waiting.data,
      expiresAt: expiresAt?.toISOString() ?? null,
      contractName: session.contractName,
      chainId: session.chainId,
      ...(chainName ? { chainName } : {}),
      ...(session.summary ? { summary: session.summary } : {}),
      constructorInputs: hints?.constructorInputs ?? [],
      warnings: asWarnings(session.warnings),
      ...(simulation ? { simulationSummary: simulation.summary } : {}),
    },
  });
}

async function markExpiredIfNeeded(session: McpPrepSession, now: Date): Promise<McpPrepSession> {
  const status = asStatus(session.status);
  if (status !== "awaiting_approval" && status !== "opened") return session;
  if (!session.approvalExpiresAt || session.approvalExpiresAt.getTime() > now.getTime()) {
    return session;
  }
  await getDb().mcpPrepSession.updateMany({
    where: {
      id: session.id,
      status: { in: [McpPrepStatus.awaiting_approval, McpPrepStatus.opened] },
    },
    data: { status: McpPrepStatus.expired },
  });
  return { ...session, status: McpPrepStatus.expired };
}

function statusEnvelope(session: McpPrepSession, deployment?: DeploymentRecord): McpEnvelope {
  const status = asStatus(session.status);
  const simulation = normalizeSimulationModel(session.simulation) ?? deployment?.simulation ?? null;
  const chainName = chainLabel(session.chainId);
  const data: Record<string, unknown> = {
    sessionStatus: status,
    ...(session.contractName ? { contractName: session.contractName } : {}),
    ...(typeof session.chainId === "number" ? { chainId: session.chainId } : {}),
    ...(chainName ? { chainName } : {}),
    ...(session.summary ? { summary: session.summary } : {}),
    simulation,
  };
  if (deployment) {
    data.deployment = deploymentData(deployment);
  }

  if (status === "deployed" && deployment) {
    const explorer = explorerTx(deployment);
    return envelope({
      status: "ok",
      sessionId: session.id,
      userMessage: explorer
        ? `${deployment.contractName} is deployed at ${deployment.address}. Explorer: ${explorer}`
        : `${deployment.contractName} is deployed at ${deployment.address}.`,
      nextStep: "Call get_integration_pack with this sessionId.",
      data,
    });
  }
  if (status === "deployed") {
    return envelope({
      status: "ok",
      sessionId: session.id,
      userMessage: "This session is marked deployed, but the deployment record is missing.",
      nextStep: "Call get_deployment_status again after the database is checked.",
      data,
    });
  }

  const url = liveApprovalUrl(session);
  if (url && (status === "awaiting_approval" || status === "opened")) {
    const waiting = waitingForSignature(session.id, url);
    return { ...waiting, data: { ...waiting.data, ...data, approvalUrl: url } };
  }
  if (status === "expired") {
    const expired = expiredLink(session.id, sessionHasCompile(session));
    return { ...expired, data };
  }
  if (status === "compiled") {
    return envelope({
      status: "ok",
      sessionId: session.id,
      userMessage: `${session.contractName ?? "The contract"} compiled. Ask me to deploy and I’ll broadcast it from Cursor after you confirm.`,
      nextStep:
        "Show a short summary. When the user agrees, call confirm_and_deploy with confirmed=true.",
      data,
    });
  }
  if (status === "failed") {
    const stored = asCompileError(session.lastError);
    const line = stored
      ? firstCompilerLine({ message: stored.message, details: stored.details })
      : "The last step failed.";
    const body = session.compileFixUsed
      ? compileFailedRetryUsed(session.id, line)
      : compileFailedRetryLeft(session.id, line);
    return { ...body, data };
  }
  if (status === "needs_input") {
    const detail = needsDetail(
      session.id,
      "I still need a detail before this contract is ready.",
    );
    return { ...detail, data: { ...detail.data, ...data } };
  }
  if (session.source) {
    return envelope({
      status: "ok",
      sessionId: session.id,
      userMessage: `${session.contractName ?? "The contract"} is generated and still needs a compile.`,
      nextStep: "Call compile_contract with this sessionId.",
      data,
    });
  }
  return envelope({
    status: "needs_input",
    sessionId: session.id,
    userMessage: "This draft is empty. Tell me what the contract should do.",
    nextStep: "Call generate_contract with this sessionId and the user’s description.",
    data,
  });
}

async function loadLinkedDeployment(
  session: McpPrepSession,
  userId: string,
): Promise<DeploymentRecord | undefined> {
  if (!session.deploymentId) return undefined;
  try {
    return await getDeploymentRecord(session.deploymentId, userId);
  } catch (error) {
    if (error instanceof DeploymentsApiError && error.code === "NOT_FOUND") {
      return undefined;
    }
    throw error;
  }
}

async function deployedStatusResult(
  session: McpPrepSession,
  userId: string,
): Promise<McpRouteResult> {
  const deployment = await loadLinkedDeployment(session, userId);
  return result(200, statusEnvelope(session, deployment));
}

export async function getSessionStatus(request: Request, sessionId: string): Promise<McpRouteResult> {
  const auth = await requireApiKey(request);
  if (!auth.ok) return auth.result;
  if (!UUID_RE.test(sessionId)) {
    return invalidBodyResult("sessionId must be a UUID.");
  }
  const found = await ownedSession(auth.key.id, sessionId);
  if (!found) return result(404, sessionNotFound());
  const session = await markExpiredIfNeeded(found, new Date());
  const deployment = await loadLinkedDeployment(session, auth.key.userId);
  return result(200, statusEnvelope(session, deployment));
}

export async function getIntegrationPack(
  request: Request,
  sessionId: string,
): Promise<McpRouteResult> {
  const auth = await requireApiKey(request);
  if (!auth.ok) return auth.result;
  if (!UUID_RE.test(sessionId)) {
    return invalidBodyResult("sessionId must be a UUID.");
  }
  const found = await ownedSession(auth.key.id, sessionId);
  if (!found) return result(404, sessionNotFound());
  const session = await markExpiredIfNeeded(found, new Date());
  if (!session.deploymentId || session.status !== McpPrepStatus.deployed) {
    const url = liveApprovalUrl(session);
    return result(200, packBeforeDeploy(session.id, url));
  }
  let deployment: DeploymentRecord;
  try {
    deployment = await getDeploymentRecord(
      session.deploymentId,
      auth.key.userId,
    );
  } catch (error) {
    if (error instanceof DeploymentsApiError && error.code === "NOT_FOUND") {
      return result(404, deploymentMissing(session.id));
    }
    throw error;
  }
  const pack = buildIntegrationPack({
    address: deployment.address,
    txHash: deployment.txHash,
    chainId: deployment.chainId,
    contractName: deployment.contractName,
    abi: deployment.abi,
    timestamp: deployment.timestamp,
    ...(deployment.summary ? { summary: deployment.summary } : {}),
    ...(deployment.ownerAddress ? { ownerAddress: deployment.ownerAddress } : {}),
  });
  const simulation =
    normalizeSimulationModel(session.simulation) ?? deployment.simulation ?? null;
  const chainName = chainLabel(deployment.chainId) ?? `chain ${deployment.chainId}`;
  return result(
    200,
    envelope({
      status: "ok",
      sessionId: session.id,
      userMessage: `Integration pack for ${deployment.contractName} on ${chainName}. It includes deployment.json, viem helpers, public env vars, and a wire-it prompt.`,
      nextStep: "Show these files to the user. Do not ask for a private key.",
      data: {
        files: pack.files,
        zipBasename: pack.zipBasename,
        simulation,
        deployment: deploymentData(deployment),
      },
    }),
  );
}

async function sessionByToken(token: string): Promise<McpPrepSession | null> {
  if (token.length < 20 || token.length > 128) return null;
  return getDb().mcpPrepSession.findUnique({
    where: { approvalTokenHash: hashSecret(token) },
  });
}

function prepDraftData(session: McpPrepSession): Record<string, unknown> {
  const simulation = normalizeSimulationModel(session.simulation);
  return {
    sessionId: session.id,
    contractSource: session.source,
    contractName: session.contractName,
    chainId: session.chainId,
    ...(session.summary ? { summary: session.summary } : {}),
    ...(simulation ? { simulation } : {}),
    sessionStatus: asStatus(session.status),
  };
}

export async function readPrep(token: string): Promise<McpRouteResult> {
  const session = await sessionByToken(token);
  if (!session) return result(404, expiredLink());
  const now = new Date();
  const decision = decidePrepRead({
    status: asStatus(session.status),
    expiresAt: session.approvalExpiresAt,
    now,
  });
  if (decision === "expired") {
    await getDb().mcpPrepSession.updateMany({
      where: {
        id: session.id,
        status: { in: [McpPrepStatus.awaiting_approval, McpPrepStatus.opened] },
      },
      data: { status: McpPrepStatus.expired },
    });
    return result(200, expiredLink(session.id, sessionHasCompile(session)));
  }
  if (decision === "mark_opened") {
    await getDb().mcpPrepSession.updateMany({
      where: { id: session.id, status: McpPrepStatus.awaiting_approval },
      data: { status: McpPrepStatus.opened, openedAt: new Date() },
    });
  }
  const fresh = (await getDb().mcpPrepSession.findUnique({ where: { id: session.id } })) ?? session;
  if (!fresh.source?.trim() || !fresh.contractName?.trim() || fresh.chainId == null) {
    return result(200, nothingToCompile(fresh.id));
  }
  const status = asStatus(fresh.status);
  return result(
    200,
    envelope({
      status: "ok",
      sessionId: fresh.id,
      userMessage:
        status === "deployed"
          ? "This contract is already deployed. You can review the source, but the approval was used."
          : "This approval link is ready. Connect your wallet in AvaCore and confirm. Your private key stays in the wallet.",
      nextStep:
        status === "deployed"
          ? "Call get_deployment_status with this sessionId."
          : "The user signs in the browser. After they confirm, call get_deployment_status.",
      data: prepDraftData(fresh),
    }),
  );
}

export async function completePrep(token: string, request: Request): Promise<McpRouteResult> {
  const session = await sessionByToken(token);
  if (!session) return result(404, expiredLink());
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return invalidBodyResult("The body is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return invalidBodyResult("The body must be a JSON object.");
  }
  const requested = (parsed as Record<string, unknown>).deploymentId;
  if (typeof requested !== "string" || !UUID_RE.test(requested.trim())) {
    return invalidBodyResult("deploymentId must be a UUID.");
  }
  const deploymentId = requested.trim().toLowerCase();

  const keyOwner = await getDb().mcpApiKey.findUnique({
    where: { id: session.apiKeyId },
    select: { userId: true },
  });
  if (!keyOwner) {
    return result(404, expiredLink());
  }

  let deployment: DeploymentRecord | undefined;
  let deploymentExists = false;
  try {
    deployment = await getDeploymentRecord(deploymentId, keyOwner.userId);
    deploymentExists = true;
  } catch (error) {
    if (error instanceof DeploymentsApiError && error.code === "NOT_FOUND") {
      deploymentExists = false;
    } else if (error instanceof DeploymentsApiError && error.code === "INVALID_BODY") {
      return invalidBodyResult("deploymentId must be a UUID.");
    } else {
      throw error;
    }
  }

  const decision = decideComplete({
    status: asStatus(session.status),
    expiresAt: session.approvalExpiresAt,
    now: new Date(),
    linkedDeploymentId: session.deploymentId,
    requestedDeploymentId: deploymentId,
    deploymentExists,
  });

  if (decision === "conflict") {
    return result(409, approvalConflict(session.id));
  }
  if (decision === "missing_deployment") {
    return result(404, deploymentMissing(session.id));
  }
  if (decision === "expired") {
    return result(200, expiredLink(session.id, sessionHasCompile(session)));
  }
  if (decision === "link") {
    const linked = await getDb().mcpPrepSession.updateMany({
      where: {
        id: session.id,
        OR: [{ deploymentId: null }, { deploymentId }],
      },
      data: {
        deploymentId,
        status: McpPrepStatus.deployed,
      },
    });
    if (linked.count === 0) {
      const fresh = await getDb().mcpPrepSession.findUnique({ where: { id: session.id } });
      if (fresh?.deploymentId === deploymentId) {
        return result(200, statusEnvelope({ ...session, status: McpPrepStatus.deployed, deploymentId }, deployment));
      }
      return result(409, approvalConflict(session.id));
    }
  }

  const freshStatus = McpPrepStatus.deployed;
  return result(
    200,
    statusEnvelope(
      { ...session, status: freshStatus, deploymentId },
      deployment,
    ),
  );
}

/**
 * Cursor confirm-and-deploy: broadcast with server PRIVATE_KEY after the user
 * explicitly agrees in chat. No browser handoff.
 */
export async function confirmAndDeploy(request: Request): Promise<McpRouteResult> {
  const auth = await requireApiKey(request);
  if (!auth.ok) return auth.result;

  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return invalidBodyResult("The body is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return invalidBodyResult("The body must be a JSON object.");
  }

  const body = parsed as Record<string, unknown>;
  const sessionId = body.sessionId;
  if (typeof sessionId !== "string" || !UUID_RE.test(sessionId.trim())) {
    return invalidBodyResult("sessionId must be a UUID.");
  }

  const session = await ownedSession(auth.key.id, sessionId.trim());
  if (!session) return result(404, sessionNotFound());
  if (session.status === McpPrepStatus.deployed) {
    return result(200, alreadyDeployedSession(session.id));
  }
  if (turnIsLocked(session)) {
    return result(409, turnAlreadyRunning(session.id));
  }
  if (!sessionHasCompile(session)) {
    return result(200, prepareBeforeCompile(session.id));
  }
  if (body.confirmed !== true) {
    return result(200, confirmDeployNeedsAgreement(session.id));
  }

  const chainId = session.chainId;
  if (typeof chainId !== "number" || !session.source?.trim() || !session.contractName?.trim()) {
    return result(200, nothingToCompile(session.id));
  }

  const chain = getSupportedChain(chainId);
  if (!chain) {
    return result(200, unsupportedChain(session.id));
  }
  if (chain.requiresRiskAcknowledgement && body.confirmMainnet !== true) {
    return result(
      200,
      confirmDeployNeedsMainnetAck(session.id, chain.name),
    );
  }

  let compiled;
  try {
    compiled = runCompilePipeline({
      source: session.source,
      contractName: session.contractName,
      chainId,
    });
  } catch (error) {
    if (!isPipelineError(error)) throw error;
    const line = firstCompilerLine({
      message: error.message,
      details: error.details,
    });
    return result(
      200,
      session.compileFixUsed
        ? compileFailedRetryUsed(session.id, line)
        : compileFailedRetryLeft(session.id, line),
    );
  }

  const hints = asDeployHints(session.deployHints) ?? compiled.deployHints;
  const constructorInputs = hints.constructorInputs as ConstructorInput[];
  const rawArgs = Array.isArray(body.constructorArgs)
    ? body.constructorArgs.map((value) =>
        typeof value === "string" ? value : String(value ?? ""),
      )
    : [];
  const parsedArgs = parseConstructorArgs(constructorInputs, rawArgs);
  if (!parsedArgs.ok) {
    return result(
      200,
      envelope({
        status: "needs_input",
        sessionId: session.id,
        userMessage: parsedArgs.message,
        nextStep:
          "Ask for the missing constructor values, then call confirm_and_deploy again with confirmed=true and constructorArgs.",
        data: {
          constructorInputs,
          requiresConstructorArgs: hints.requiresConstructorArgs,
        },
      }),
    );
  }

  await getDb().mcpPrepSession.update({
    where: { id: session.id },
    data: { turnLock: new Date() },
  });

  try {
    const deployed = await deployWithServerKey({
      chainId,
      abi: compiled.abi as Abi,
      bytecode: compiled.bytecode as Hex,
      args: parsedArgs.args,
    });

    if (!deployed.ok) {
      if (deployed.code === "MISSING_PRIVATE_KEY") {
        return result(200, confirmDeployMissingKey(session.id));
      }
      return result(
        200,
        envelope({
          status: "failed",
          sessionId: session.id,
          userMessage: `Deploy failed: ${deployed.message}`,
          nextStep:
            "Fix the issue (RPC, balance, or constructor args) and call confirm_and_deploy again after the user re-confirms, or use prepare_deployment for a browser wallet.",
          data: { code: deployed.code },
        }),
      );
    }

    const simulation = normalizeSimulationModel(session.simulation);
    let record: DeploymentRecord;
    try {
      record = await createDeployment({
        userId: auth.key.userId,
        walletAddress: deployed.walletAddress,
        contractAddress: deployed.contractAddress,
        contractName: session.contractName,
        chainId,
        txHash: deployed.txHash,
        abi: compiled.abi as Abi,
        bytecode: compiled.bytecode,
        source: session.source,
        ...(session.summary?.trim() ? { summary: session.summary.trim() } : {}),
        ...(simulation ? { simulation } : {}),
        ...(deployed.gasUsed ? { gasUsed: deployed.gasUsed } : {}),
        ...(deployed.effectiveGasPrice
          ? { effectiveGasPrice: deployed.effectiveGasPrice }
          : {}),
        ...(deployed.feeWei ? { feeWei: deployed.feeWei } : {}),
      });
    } catch (error) {
      if (error instanceof DeploymentsApiError) {
        return result(
          200,
          envelope({
            status: "failed",
            sessionId: session.id,
            userMessage: `On-chain deploy succeeded at ${deployed.contractAddress}, but saving the record failed: ${error.message}. Tx: ${deployed.txHash}`,
            nextStep:
              "Call get_deployment_status. Do not redeploy — the contract is already on-chain.",
            data: {
              address: deployed.contractAddress,
              txHash: deployed.txHash,
              chainId,
            },
          }),
        );
      }
      throw error;
    }

    await getDb().mcpPrepSession.update({
      where: { id: session.id },
      data: {
        status: McpPrepStatus.deployed,
        deploymentId: record.id,
        turnLock: null,
        warnings: compiled.warnings as unknown as Prisma.InputJsonValue,
        deployHints: compiled.deployHints as unknown as Prisma.InputJsonValue,
        lastError: Prisma.DbNull,
      },
    });

    const explorer = explorerTx(record);
    return result(
      200,
      envelope({
        status: "ok",
        sessionId: session.id,
        userMessage: explorer
          ? `${record.contractName} deployed at ${record.address}. Explorer: ${explorer}`
          : `${record.contractName} deployed at ${record.address}.`,
        nextStep: "Call get_integration_pack with this sessionId.",
        data: deploymentData(record),
      }),
    );
  } finally {
    await getDb().mcpPrepSession.update({
      where: { id: session.id },
      data: { turnLock: null },
    }).catch(() => undefined);
  }
}
