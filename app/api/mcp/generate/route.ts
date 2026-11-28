/**
 * POST /api/mcp/generate
 *
 * One contract-generation turn. Restores the saved transcript and last
 * contract into runChat, then persists the new snapshot and simulation.
 *
 * Body: { message: string, sessionId?: string, retryCompile?: boolean }
 * Header: Authorization: Bearer ac_...
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { generateContract } from "@/lib/mcp/service";

export async function POST(request: Request) {
  return runMcpRoute("POST /api/mcp/generate", () => generateContract(request));
}
