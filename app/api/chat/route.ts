/**
 * POST /api/chat
 *
 * AI contract-generation endpoint (OpenAI-compatible provider via AI_* env).
 * Orchestrates clarify → generate → validateSource + compile gates before
 * readyToCompile. Frontend still calls POST /api/compile for deploy prep.
 *
 * Body:
 *   {
 *     "sessionId": string,   // client-generated UUID
 *     "message": string,
 *     "compileError"?: { "code": string, "message": string, "details"?: string[] }
 *   }
 *
 * Success (200): ChatResponse
 *   {
 *     "message": string,
 *     "readyToCompile": boolean,
 *     "sessionId": string,
 *     "contractSource"?: string,
 *     "contractName"?: string,
 *     "chainId"?: number,
 *     "summary"?: string
 *   }
 *
 * Failure (400/502/500): { error: string }
 *
 * --- Example conversation (dev server: npm run dev; Ollama running) ---
 *
 * 1) Clarify / generate tip jar on Fuji:
 *
 *   curl -s -X POST http://localhost:3000/api/chat \
 *     -H 'content-type: application/json' \
 *     -d '{"sessionId":"demo-1","message":"Fuji tip jar: public tip, owner withdraw, pause blocks deposits only"}' \
 *     | jq '{message, readyToCompile, contractName, chainId, summary}'
 *
 * 2) When readyToCompile is true, compile for deploy:
 *
 *   # assume previous response saved as chat.json
 *   jq '{source:.contractSource, contractName, chainId}' chat.json \
 *     | curl -s -X POST http://localhost:3000/api/compile \
 *         -H 'content-type: application/json' -d @- \
 *     | jq '{success, contractName, bytecode:(.bytecode|length)}'
 *
 * 3) Feed a compile failure back for revision:
 *
 *   curl -s -X POST http://localhost:3000/api/chat \
 *     -H 'content-type: application/json' \
 *     -d '{
 *       "sessionId":"demo-1",
 *       "message":"Please fix the contract",
 *       "compileError":{"code":"COMPILE_ERROR","message":"ParserError: Expected ;","details":["line 42"]}
 *     }' | jq '{message, readyToCompile, contractName}'
 *
 * 4) Unsupported chain (model/user asks for Ethereum mainnet) — refuse:
 *
 *   curl -s -X POST http://localhost:3000/api/chat \
 *     -H 'content-type: application/json' \
 *     -d '{"sessionId":"demo-2","message":"Deploy a vault on Ethereum mainnet chainId 1"}' \
 *     | jq '{message, readyToCompile}'
 */

import { NextResponse } from "next/server";

import {
  ChatOrchestratorError,
  runChat,
  type ChatCompileError,
  type ChatRequest,
} from "@/lib/ai";

type ChatBody = {
  sessionId?: unknown;
  message?: unknown;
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
      'Invalid JSON body. Expected { sessionId: string, message: string, compileError?: object }.',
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

  const input: ChatRequest = {
    sessionId: body.sessionId,
    message: body.message,
  };
  if (compileError) {
    input.compileError = compileError;
  }

  try {
    const result = await runChat(input);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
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
