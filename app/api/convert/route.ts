/**
 * POST /api/convert
 *
 * Same-Solidity retarget to a supported conversion chain (no AI rewrite).
 * Validates source, compiles for the target chain, returns a locked deploy draft payload.
 *
 * Body:
 *   {
 *     "source": string,
 *     "contractName": string,
 *     "targetChainId": number,
 *     "sourceChainId"?: number,
 *     "originalDeploymentId"?: string,
 *     "summary"?: string,
 *     "compile"?: boolean   // default true
 *   }
 */

import { NextResponse } from "next/server";

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import { retargetConvertSource } from "@/lib/conversion/retarget";

type ConvertBody = {
  source?: unknown;
  contractName?: unknown;
  targetChainId?: unknown;
  sourceChainId?: unknown;
  originalDeploymentId?: unknown;
  summary?: unknown;
  compile?: unknown;
};

function statusForCode(code: string): number {
  switch (code) {
    case "INVALID_BODY":
    case "UNSUPPORTED_SOURCE_CHAIN":
    case "UNSUPPORTED_TARGET_CHAIN":
    case "SAME_CHAIN":
    case "VALIDATION_FAILED":
      return 400;
    case "COMPILATION_FAILED":
      return 422;
    case "INTERNAL_ERROR":
      return 500;
    default:
      return 400;
  }
}

export async function POST(request: Request) {
  try {
    await requireUserFromRequest(request);
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    throw error;
  }

  let body: ConvertBody;
  try {
    body = (await request.json()) as ConvertBody;
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_BODY",
        message:
          'Invalid JSON body. Expected { source, contractName, targetChainId, sourceChainId?, originalDeploymentId?, summary?, compile? }.',
      },
      { status: 400 },
    );
  }

  if (typeof body.source !== "string") {
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_BODY",
        message: 'Field "source" must be a string containing Solidity.',
      },
      { status: 400 },
    );
  }
  if (typeof body.contractName !== "string") {
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_BODY",
        message: 'Field "contractName" must be a string.',
      },
      { status: 400 },
    );
  }
  if (typeof body.targetChainId !== "number" || !Number.isFinite(body.targetChainId)) {
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_BODY",
        message: 'Field "targetChainId" must be a finite number.',
      },
      { status: 400 },
    );
  }

  console.info("[POST /api/convert]", {
    contractName: body.contractName,
    targetChainId: body.targetChainId,
    sourceChainId:
      typeof body.sourceChainId === "number" ? body.sourceChainId : null,
    sourceLength: body.source.length,
  });

  const result = retargetConvertSource({
    source: body.source,
    contractName: body.contractName,
    targetChainId: body.targetChainId,
    ...(typeof body.sourceChainId === "number"
      ? { sourceChainId: body.sourceChainId }
      : {}),
    ...(typeof body.originalDeploymentId === "string"
      ? { originalDeploymentId: body.originalDeploymentId }
      : {}),
    ...(typeof body.summary === "string" ? { summary: body.summary } : {}),
    ...(typeof body.compile === "boolean" ? { compile: body.compile } : {}),
  });

  if (!result.success) {
    console.info("[POST /api/convert] fail", {
      code: result.code,
      message: result.message,
    });
    return NextResponse.json(result, { status: statusForCode(result.code) });
  }

  console.info("[POST /api/convert] ok", {
    contractName: result.draft.contractName,
    chainId: result.draft.chainId,
    compiled: Boolean(result.compile),
  });

  return NextResponse.json(result, { status: 200 });
}
