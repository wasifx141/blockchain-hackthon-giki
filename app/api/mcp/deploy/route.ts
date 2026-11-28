/**
 * POST /api/mcp/deploy
 *
 * Cursor confirm-and-deploy: broadcast with server PRIVATE_KEY after the user
 * agrees in chat. No browser wallet handoff.
 *
 * Body: {
 *   sessionId: string,
 *   confirmed: true,
 *   confirmMainnet?: true,   // required for Avalanche C-Chain
 *   constructorArgs?: string[]
 * }
 */

import { runMcpRoute } from "@/lib/mcp/http";
import { confirmAndDeploy } from "@/lib/mcp/service";

export async function POST(request: Request) {
  return runMcpRoute("POST /api/mcp/deploy", () => confirmAndDeploy(request));
}
