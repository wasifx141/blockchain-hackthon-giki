/**
 * GET /api/mcp/sessions/:id
 *
 * Status for the API key that created the session. Includes the stored
 * simulation, and the deployment address after the user signs.
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { getSessionStatus } from "@/lib/mcp/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return runMcpRoute("GET /api/mcp/sessions/:id", () => getSessionStatus(request, id));
}
