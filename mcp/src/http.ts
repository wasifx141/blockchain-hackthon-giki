/**
 * Optional Streamable HTTP transport. Stdio is the Cursor path.
 * Logs go to stderr.
 *
 * On Vercel this file is the Express service entrypoint (default export),
 * publicly routed at /mcp. Locally, `npm run mcp:http` listens on
 * PORT (or MCP_HTTP_PORT, default 8787).
 *
 * Stateless mode (no session id): each request gets a fresh transport.
 * Cursor opens GET /mcp as a standalone SSE after initialize; without a
 * real stream it never finishes tool discovery (0 tools in the UI).
 * POST uses JSON responses so tools/list is easy for clients to parse.
 *
 * AVACORE_BASE_URL is injected by the Vercel service binding (mcp → app).
 * Do not set that variable in the Vercel dashboard for the mcp service.
 * Approval links are built by the app using AVACORE_PUBLIC_URL (set on app).
 */

import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Request, Response } from "express";

import { createHttpClientFromEnv } from "./client.js";
import { createAvacoreServer } from "./server.js";

function apiKeyFromHeader(header: string | undefined): string | undefined {
  if (!header?.trim()) return process.env.AVACORE_API_KEY?.trim() || undefined;
  const bearer = /^Bearer\s+(\S+)\s*$/i.exec(header.trim());
  return bearer?.[1] ?? header.trim();
}

function createTransport() {
  return new StreamableHTTPServerTransport({
    // Stateless: Cursor (and Vercel) cannot pin POSTs to a sticky session.
    sessionIdGenerator: undefined,
    // Plain JSON for request/response POSTs (initialize, tools/list, tools/call).
    enableJsonResponse: true,
  });
}

function clientFromRequest(req: Request) {
  return createHttpClientFromEnv({
    apiKey: apiKeyFromHeader(
      typeof req.headers.authorization === "string" ? req.headers.authorization : undefined,
    ),
  });
}

async function handleMcp(
  req: Request,
  res: Response,
  route: string,
  parsedBody?: unknown,
): Promise<void> {
  const server = createAvacoreServer(clientFromRequest(req));
  const transport = createTransport();
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, parsedBody);
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        scope: "avacore-mcp",
        route,
        code: name,
      }),
    );
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null,
      });
    }
  }
}

const isVercel = Boolean(process.env.VERCEL);
/** Prefer Vercel's PORT; fall back to MCP_HTTP_PORT for local `npm run mcp:http`. */
const port = Number(process.env.PORT ?? process.env.MCP_HTTP_PORT ?? "8787");
/** Localhost for standalone listen; 0.0.0.0 on Vercel (no DNS-rebinding Host check). */
const host = isVercel ? "0.0.0.0" : "127.0.0.1";
const app = createMcpExpressApp({ host });

app.get("/mcp", (req: Request, res: Response) => {
  void handleMcp(req, res, "GET /mcp");
});

app.delete("/mcp", (req: Request, res: Response) => {
  void handleMcp(req, res, "DELETE /mcp");
});

app.post("/mcp", (req: Request, res: Response) => {
  void handleMcp(req, res, "POST /mcp", req.body);
});

export default app;

// Express-on-Vercel uses the default export. Standalone / local still listens.
if (!isVercel) {
  const httpServer = app.listen(port, host, () => {
    console.error(`AvaCore MCP HTTP listening on http://${host}:${port}/mcp`);
  });

  httpServer.on("error", (error: NodeJS.ErrnoException) => {
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        scope: "avacore-mcp",
        route: "listen",
        code: error.code ?? error.name,
      }),
    );
    process.exit(1);
  });
}
