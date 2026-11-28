/**
 * DELETE /api/mcp/keys/:id
 *
 * Revoke a key from Settings by id. The plaintext is never required here
 * because it is not stored after the one-time reveal.
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { revokeApiKeyById } from "@/lib/mcp/service";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return runMcpRoute("DELETE /api/mcp/keys/:id", () => revokeApiKeyById(id));
}
