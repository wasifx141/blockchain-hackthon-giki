/**
 * POST /api/mcp/keys — mint an MCP API key (plaintext returned once).
 * GET  /api/mcp/keys — list active keys for the signed-in user (prefix only).
 *
 * Set MCP_KEY_CREATION=disabled to refuse new keys.
 */

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import { runMcpRoute } from "@/lib/mcp/http";
import { listApiKeys, mintApiKey } from "@/lib/mcp/service";

export async function GET(request: Request) {
  let user;
  try {
    user = await requireUserFromRequest(request);
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    throw error;
  }
  return runMcpRoute("GET /api/mcp/keys", () => listApiKeys(user.id));
}

export async function POST(request: Request) {
  let user;
  try {
    user = await requireUserFromRequest(request);
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    throw error;
  }
  return runMcpRoute("POST /api/mcp/keys", () => mintApiKey(request, user.id));
}
