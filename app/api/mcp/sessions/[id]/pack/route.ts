/**
 * GET /api/mcp/sessions/:id/pack
 *
 * Integration pack text files after deploy, plus the stored simulation JSON.
 * Before deploy, returns the approval link instead of an address.
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { getIntegrationPack } from "@/lib/mcp/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return runMcpRoute("GET /api/mcp/sessions/:id/pack", () =>
    getIntegrationPack(request, id),
  );
}
