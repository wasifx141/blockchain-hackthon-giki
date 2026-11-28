/**
 * GET /api/auth/me — current authenticated user, or 401.
 */

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { handleMe } from "@/lib/auth/service";
import { DatabaseConfigError } from "@/lib/db";

export async function GET(request: Request) {
  try {
    return await handleMe(request);
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return toAuthErrorResponse(
        new AuthError("MISCONFIGURED", error.message, 503),
      );
    }
    return toAuthErrorResponse(error);
  }
}
