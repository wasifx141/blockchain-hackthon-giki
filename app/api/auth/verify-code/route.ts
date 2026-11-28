/**
 * POST /api/auth/verify-code
 * Body: { email: string, code: string, purpose: "signup" | "signin" | "recovery" }
 * Sets httpOnly session cookie on success.
 */

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { handleVerifyCode } from "@/lib/auth/service";
import { DatabaseConfigError } from "@/lib/db";

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new AuthError(
        "INVALID_BODY",
        'Expected JSON body { email: string, code: string, purpose: "signup" | "signin" | "recovery" }.',
        400,
      );
    }

    if (!body || typeof body !== "object") {
      throw new AuthError("INVALID_BODY", "Invalid JSON body.", 400);
    }

    const { response } = await handleVerifyCode(
      request,
      body as { email?: unknown; code?: unknown; purpose?: unknown },
    );
    return response;
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return toAuthErrorResponse(
        new AuthError("MISCONFIGURED", error.message, 503),
      );
    }
    return toAuthErrorResponse(error);
  }
}
