/**
 * POST /api/mcp/prep/:token/complete
 *
 * Link a verified deployment to this approval. The same deployment id can
 * be sent again. A different id is refused and does not overwrite.
 *
 * Body: { deploymentId: string }
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { completePrep } from "@/lib/mcp/service";

type RouteContext = { params: Promise<{ token: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { token } = await context.params;
  return runMcpRoute("POST /api/mcp/prep/:token/complete", () =>
    completePrep(token, request),
  );
}
