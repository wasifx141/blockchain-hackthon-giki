/**
 * POST /api/auth/request-code
 * Body: { email: string, purpose: "signup" | "signin" | "recovery" }
 */

import { NextResponse } from "next/server";
import { toAuthErrorResponse } from "@/lib/auth/errors";
import { handleRequestCode } from "@/lib/auth/service";
import { DatabaseConfigError } from "@/lib/db";
import { AuthError } from "@/lib/auth/errors";

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new AuthError(
        "INVALID_BODY",
        'Expected JSON body { email: string, purpose: "signup" | "signin" | "recovery" }.',
        400,
      );
    }

    if (!body || typeof body !== "object") {
      throw new AuthError("INVALID_BODY", "Invalid JSON body.", 400);
    }

    const result = await handleRequestCode(
      body as { email?: unknown; purpose?: unknown },
    );
    return NextResponse.json({
      success: true,
      email: result.email,
      expiresInSeconds: result.expiresInSeconds,
      message: "Verification code sent.",
    });
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return toAuthErrorResponse(
        new AuthError("MISCONFIGURED", error.message, 503),
      );
    }
    return toAuthErrorResponse(error);
  }
}
