/**
 * GET /api/mcp/prep/:token
 *
 * Public draft for the deploy wizard. The token is the credential.
 * Opening an awaiting link marks it opened. A repeat does not error.
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { readPrep } from "@/lib/mcp/service";

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  return runMcpRoute("GET /api/mcp/prep/:token", () => readPrep(token));
}
