/**
 * POST /api/auth/logout — revoke session and clear cookie.
 */

import { toAuthErrorResponse } from "@/lib/auth/errors";
import { handleLogout } from "@/lib/auth/service";

export async function POST(request: Request) {
  try {
    return await handleLogout(request);
  } catch (error) {
    return toAuthErrorResponse(error);
  }
}
