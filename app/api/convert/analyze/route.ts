/**
 * POST /api/convert/analyze
 *
 * Static analysis of pasted Solidity before retarget.
 * Body: { source: string, contractName?: string, sourceChainId?: number }
 */

import { NextResponse } from "next/server";

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import { analyzeConvertSource } from "@/lib/conversion/analyze";

type AnalyzeBody = {
  source?: unknown;
  contractName?: unknown;
  sourceChainId?: unknown;
};

export async function POST(request: Request) {
  try {
    await requireUserFromRequest(request);
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    throw error;
  }

  let body: AnalyzeBody;
  try {
    body = (await request.json()) as AnalyzeBody;
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_BODY",
        message:
          'Invalid JSON body. Expected { source: string, contractName?: string, sourceChainId?: number }.',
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

  const result = analyzeConvertSource({
    source: body.source,
    ...(typeof body.contractName === "string"
      ? { contractName: body.contractName }
      : {}),
    ...(typeof body.sourceChainId === "number"
      ? { sourceChainId: body.sourceChainId }
      : {}),
  });

  if (!result.success) {
    return NextResponse.json(result, { status: 400 });
  }

  return NextResponse.json(result, { status: 200 });
}
