/**
 * POST /api/mcp/keys — mint an MCP API key (plaintext returned once).
 * GET  /api/mcp/keys — list active keys (prefix only, never the secret).
 *
 * Set MCP_KEY_CREATION=disabled to refuse new keys.
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { listApiKeys, mintApiKey } from "@/lib/mcp/service";

export async function GET() {
  return runMcpRoute("GET /api/mcp/keys", () => listApiKeys());
}

export async function POST(request: Request) {
  return runMcpRoute("POST /api/mcp/keys", () => mintApiKey(request));
}
