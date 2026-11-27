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
 *     "compileError"?: { "code": string, "message": string, "details"?: string[] }
 *   }
 */

import { NextResponse } from "next/server";

import {
  ChatOrchestratorError,
  runChat,
  type ChatCompileError,
  type ChatRequest,
} from "@/lib/ai";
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
};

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
  return result;
}

export async function POST(request: Request) {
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
  try {
    compileError = parseCompileError(body.compileError);
  } catch (error) {
    if (error instanceof ChatOrchestratorError) {
      return errorResponse(error.message, error.httpStatus);
    }
    return errorResponse("Invalid compileError payload.", 400);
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

  try {
    if (walletAddress) {
      await hydrateMemoryStoreFromDb({
        sessionId: body.sessionId.trim(),
        walletAddress,
      });
    }

    const result = await runChat(input);

    if (walletAddress) {
      try {
        await persistChatTurn({
          sessionId: result.sessionId,
          walletAddress,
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
                }
              : null,
        });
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
    }

    return NextResponse.json(result, { status: 200 });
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
