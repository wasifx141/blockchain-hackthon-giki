/**
 * POST /api/compile
 *
 * Deployment-prep endpoint: validate chain + source, compile with solc-js,
 * return ABI + bytecode for the user's wallet to deploy later.
 *
 * Body:
 *   {
 *     "source": string,        // full Solidity (single file; OZ via imports)
 *     "contractName": string,  // exact contract to extract
 *     "chainId": number        // must be in lib/chains.ts
 *   }
 *
 * Success (200): { success: true, abi, bytecode, deployedBytecode?, ... }
 * Failure (400/422/500): { success: false, code, message, details?, supportedChains? }
 *
 * Never returns raw stack traces to the client.
 *
 * --- Test helpers (dev server must be running: npm run dev) ---
 *
 * Valid SimpleVault-style compile:
 *
 *   SOURCE=$(jq -Rs . < contracts/SimpleVault.sol)
 *   curl -s -X POST http://localhost:3000/api/compile \
 *     -H 'content-type: application/json' \
 *     -d "{\"source\":$SOURCE,\"contractName\":\"SimpleVault\",\"chainId\":43113}" \
 *     | jq '{success, contractName, chainId, bytecode:(.bytecode|length), warnings}'
 *
 * Unsupported chain (must refuse before compile):
 *
 *   curl -s -X POST http://localhost:3000/api/compile \
 *     -H 'content-type: application/json' \
 *     -d "{\"source\":$SOURCE,\"contractName\":\"SimpleVault\",\"chainId\":1}" \
 *     | jq .
 *
 * Validation failure (dangerous pattern) — use a source containing selfdestruct.
 */

import { NextResponse } from "next/server";

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import {
  PipelineError,
  toCompileErrorResponse,
} from "@/lib/pipeline/errors";
import { runCompilePipeline } from "@/lib/pipeline/run-compile-pipeline";
import { supportedChainsSummary } from "@/lib/pipeline/validate-chain";

type CompileBody = {
  source?: unknown;
  contractName?: unknown;
  chainId?: unknown;
};

function invalidBody(message: string) {
  return NextResponse.json(
    new PipelineError("INVALID_BODY", message, {
      supportedChains: supportedChainsSummary(),
    }).toJSON(),
    { status: 400 },
  );
}

export async function POST(request: Request) {
  try {
    await requireUserFromRequest(request);
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    throw error;
  }

  let body: CompileBody;

  try {
    body = (await request.json()) as CompileBody;
  } catch {
    return invalidBody(
      'Invalid JSON body. Expected { source: string, contractName: string, chainId: number }.',
    );
  }

  const { source, contractName, chainId } = body;

  if (typeof source !== "string") {
    return invalidBody('Field "source" must be a string containing Solidity.');
  }
  if (typeof contractName !== "string") {
    return invalidBody('Field "contractName" must be a string.');
  }
  if (typeof chainId !== "number" || !Number.isFinite(chainId)) {
    return invalidBody(
      'Field "chainId" must be a finite number (e.g. 43113 for Avalanche Fuji).',
    );
  }

  try {
    console.info("[POST /api/compile]", {
      contractName,
      chainId,
      sourceLength: typeof source === "string" ? source.length : 0,
    });
    const result = runCompilePipeline(
      {
        source,
        contractName,
        chainId,
      },
      "pasted",
    );
    console.info("[POST /api/compile] ok", {
      contractName: result.contractName,
      chainId: result.chainId,
      bytecodeLength: result.bytecode?.length ?? 0,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    // Expected PipelineErrors are already structured; unexpected ones are sanitized.
    if (!(error instanceof PipelineError)) {
      console.error("[POST /api/compile] unexpected error:", error);
    } else if (error.code === "INTERNAL_ERROR") {
      console.error("[POST /api/compile] internal pipeline error:", error);
    } else {
      console.info(
        `[POST /api/compile] ${error.code}: ${error.message}`,
        error.details ?? [],
      );
    }

    const { body: errorBody, httpStatus } = toCompileErrorResponse(error);
    return NextResponse.json(errorBody, { status: httpStatus });
  }
}
