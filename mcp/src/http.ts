/**
 * Optional Streamable HTTP transport. Stdio is the Cursor path.
 * Logs go to stderr.
 *
 * On Vercel this file is the Express service entrypoint (default export),
 * publicly routed at /mcp. Locally, `npm run mcp:http` listens on
 * PORT (or MCP_HTTP_PORT, default 8787).
 *
 * Stateless serverless mode: each POST gets a fresh transport (no session id).
 * Cursor always opens a GET SSE after initialize; the Streamable HTTP spec
 * allows 405 here when the server does not offer a standalone SSE stream.
 * Express's default 404 ("Cannot GET /mcp") is treated as a fatal session
 * error by Cursor — so GET/DELETE must return 405, not fall through.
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

/** Spec-friendly rejection when standalone SSE / session delete are unsupported. */
function methodNotAllowed(res: Response) {
  res.setHeader("Allow", "POST");
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed." },
    id: null,
  });
}

const isVercel = Boolean(process.env.VERCEL);
/** Prefer Vercel's PORT; fall back to MCP_HTTP_PORT for local `npm run mcp:http`. */
const port = Number(process.env.PORT ?? process.env.MCP_HTTP_PORT ?? "8787");
/** Localhost for standalone listen; 0.0.0.0 on Vercel (no DNS-rebinding Host check). */
const host = isVercel ? "0.0.0.0" : "127.0.0.1";
const app = createMcpExpressApp({ host });

app.get("/mcp", (_req: Request, res: Response) => {
  methodNotAllowed(res);
});

app.delete("/mcp", (_req: Request, res: Response) => {
  methodNotAllowed(res);
});

app.post("/mcp", async (req: Request, res: Response) => {
  const server = createAvacoreServer(
    createHttpClientFromEnv({
      apiKey: apiKeyFromHeader(
        typeof req.headers.authorization === "string" ? req.headers.authorization : undefined,
      ),
    }),
  );
  try {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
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
        route: "POST /mcp",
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
