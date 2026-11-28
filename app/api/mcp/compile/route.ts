/**
 * POST /api/mcp/compile
 *
 * Compile the contract stored on an MCP session. Does not move a deployed
 * session backward. A failure offers one regenerate, then stops.
 *
 * Body: { sessionId: string }
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { compileContract } from "@/lib/mcp/service";

export async function POST(request: Request) {
  return runMcpRoute("POST /api/mcp/compile", () => compileContract(request));
}
