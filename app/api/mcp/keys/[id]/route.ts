/**
 * DELETE /api/mcp/keys/:id
 *
 * Revoke a key owned by the signed-in user. The plaintext is never required
 * because it is not stored after the one-time reveal.
 */

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import { runMcpRoute } from "@/lib/mcp/http";
import { revokeApiKeyById } from "@/lib/mcp/service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUserFromRequest(request);
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    throw error;
  }
  const { id } = await context.params;
  return runMcpRoute("DELETE /api/mcp/keys/:id", () =>
    revokeApiKeyById(id, user.id),
  );
}
