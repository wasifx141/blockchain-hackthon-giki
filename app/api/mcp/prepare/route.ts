/**
 * POST /api/mcp/prepare
 *
 * Create an approval link, or return the current unexpired link again.
 *
 * Body: { sessionId: string }
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { prepareDeployment } from "@/lib/mcp/service";

export async function POST(request: Request) {
  return runMcpRoute("POST /api/mcp/prepare", () => prepareDeployment(request));
}
