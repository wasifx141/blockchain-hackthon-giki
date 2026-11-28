/**
 * DELETE /api/mcp/keys/current
 *
 * Revoke the API key in the Authorization: Bearer header.
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { revokeCurrentKey } from "@/lib/mcp/service";

export async function DELETE(request: Request) {
  return runMcpRoute("DELETE /api/mcp/keys/current", () => revokeCurrentKey(request));
}
