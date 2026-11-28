/**
 * GET /api/mcp/chains
 *
 * Supported networks for the MCP. Requires the same API key as the other tools.
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { listSupportedChains } from "@/lib/mcp/service";

export async function GET(request: Request) {
  return runMcpRoute("GET /api/mcp/chains", () => listSupportedChains(request));
}
