/**
 * POST /api/chat
 *
 * AI contract-generation endpoint (OpenAI-compatible provider via AI_* env).
 * When walletAddress is provided, hydrates history from Neon and persists the turn.
 *
 * Body:
 *   {
 *     "sessionId": string,
 *     "message": string,
 *     "walletAddress"?: string,
 *     "compileError"?: { "code": string, "message": string, "details"?: string[], "contractSource"?: string, "contractName"?: string, "chainId"?: number }
 *   }
 */

import { NextResponse } from "next/server";

import {
  ChatOrchestratorError,
  runChat,
  type ChatCompileError,
  type ChatRequest,
} from "@/lib/ai";
import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import {
  hydrateMemoryStoreFromDb,
  persistChatTurn,
} from "@/lib/db/chat";
import {
  DeploymentsApiError,
  toDeploymentsErrorResponse,
} from "@/lib/db/errors";

type ChatBody = {
  sessionId?: unknown;
  message?: unknown;
  walletAddress?: unknown;
  compileError?: unknown;
  priorMessages?: unknown;
  dropLastContract?: unknown;
};

function parsePriorMessages(
  value: unknown,
): Array<{ role: "user" | "assistant"; content: string }> | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new ChatOrchestratorError(
      'Field "priorMessages" must be an array of { role, content }.',
      400,
    );
  }
  if (value.length > 40) {
    throw new ChatOrchestratorError(
      'Field "priorMessages" is too long (max 40 turns).',
      400,
    );
  }
  const out: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const row of value) {
    if (!row || typeof row !== "object") {
      throw new ChatOrchestratorError(
        'Each priorMessages entry must be an object with role and content.',
        400,
      );
    }
    const m = row as Record<string, unknown>;
    if (m.role !== "user" && m.role !== "assistant") {
      throw new ChatOrchestratorError(
        'priorMessages role must be "user" or "assistant".',
        400,
      );
    }
    if (typeof m.content !== "string" || !m.content.trim()) {
      throw new ChatOrchestratorError(
        "priorMessages content must be a non-empty string.",
        400,
      );
    }
    out.push({
      role: m.role,
      content: m.content.slice(0, 200_000),
    });
  }
  return out;
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function parseCompileError(value: unknown): ChatCompileError | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "object") {
    throw new ChatOrchestratorError(
      'Field "compileError" must be an object with code and message.',
      400,
    );
  }
  const row = value as Record<string, unknown>;
  if (typeof row.code !== "string" || !row.code.trim()) {
    throw new ChatOrchestratorError(
      'Field "compileError.code" must be a non-empty string.',
      400,
    );
  }
  if (typeof row.message !== "string" || !row.message.trim()) {
    throw new ChatOrchestratorError(
      'Field "compileError.message" must be a non-empty string.',
      400,
    );
  }
  const result: ChatCompileError = {
    code: row.code.trim(),
    message: row.message.trim(),
  };
  if (Array.isArray(row.details)) {
    result.details = row.details
      .filter((d): d is string => typeof d === "string")
      .slice(0, 20);
  }
  if (typeof row.contractSource === "string" && row.contractSource.trim()) {
    result.contractSource = row.contractSource.slice(0, 200_000);
  }
  if (typeof row.contractName === "string" && row.contractName.trim()) {
    result.contractName = row.contractName.trim().slice(0, 80);
  }
  if (typeof row.chainId === "number" && Number.isFinite(row.chainId)) {
    result.chainId = Math.trunc(row.chainId);
  }
  return result;
}

export async function POST(request: Request) {
  let user;
  try {
    user = await requireUserFromRequest(request);
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    throw error;
  }

  let body: ChatBody;

  try {
    body = (await request.json()) as ChatBody;
  } catch {
    return errorResponse(
      'Invalid JSON body. Expected { sessionId: string, message: string, walletAddress?: string, compileError?: object }.',
      400,
    );
  }

  let compileError: ChatCompileError | undefined;
  let priorMessages:
    | Array<{ role: "user" | "assistant"; content: string }>
    | undefined;
  try {
    compileError = parseCompileError(body.compileError);
    priorMessages = parsePriorMessages(body.priorMessages);
  } catch (error) {
    if (error instanceof ChatOrchestratorError) {
      return errorResponse(error.message, error.httpStatus);
    }
    return errorResponse("Invalid compileError or priorMessages payload.", 400);
  }

  if (typeof body.sessionId !== "string") {
    return errorResponse('Field "sessionId" must be a string.', 400);
  }
  if (typeof body.message !== "string") {
    return errorResponse('Field "message" must be a string.', 400);
  }

  const walletAddress =
    typeof body.walletAddress === "string" && body.walletAddress.trim()
      ? body.walletAddress.trim()
      : undefined;
  const dropLastContract = body.dropLastContract === true;

  const input: ChatRequest = {
    sessionId: body.sessionId,
    message: body.message,
  };
  if (compileError) {
    input.compileError = compileError;
  }
  if (walletAddress) {
    input.walletAddress = walletAddress;
  }
  if (priorMessages !== undefined) {
    input.priorMessages = priorMessages;
  }
  if (dropLastContract) {
    input.dropLastContract = true;
  }

  try {
    await hydrateMemoryStoreFromDb({
      sessionId: body.sessionId.trim(),
      userId: user.id,
    });

    const result = await runChat(input);

    let historySaved = false;
    try {
      await persistChatTurn({
        sessionId: result.sessionId,
        userId: user.id,
        ...(walletAddress ? { walletAddress } : {}),
        userMessage: body.message.trim(),
        assistantMessage: result.message,
        lastContract:
          result.readyToCompile &&
          result.contractSource &&
          result.contractName &&
          result.chainId !== undefined
            ? {
                contractSource: result.contractSource,
                contractName: result.contractName,
                chainId: result.chainId,
                ...(result.summary ? { summary: result.summary } : {}),
                ...(result.simulation
                  ? { simulation: result.simulation }
                  : {}),
              }
            : null,
        // Always rewrite from the client transcript when priorMessages is sent
        // (edit/retry, or full sync).
        ...(priorMessages !== undefined ? { priorMessages } : {}),
        ...(dropLastContract ? { dropLastContract: true } : {}),
      });
      historySaved = true;
    } catch (persistError) {
      // Chat answer already succeeded — log persistence failures, don't fail the turn.
      if (persistError instanceof DeploymentsApiError) {
        console.error(
          "[POST /api/chat] persist failed:",
          persistError.code,
          persistError.message,
        );
      } else {
        console.error("[POST /api/chat] persist unexpected error:", persistError);
      }
    }

    return NextResponse.json(
      {
        ...result,
        historySaved,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof DeploymentsApiError) {
      return toDeploymentsErrorResponse(error);
    }
    if (error instanceof ChatOrchestratorError) {
      if (error.httpStatus >= 500) {
        console.error("[POST /api/chat] orchestrator error:", error.message);
      }
      return errorResponse(error.message, error.httpStatus);
    }

    console.error("[POST /api/chat] unexpected error:", error);
    return errorResponse(
      "Unexpected server error while generating the contract.",
      500,
    );
  }
}
