/**
 * Optional Streamable HTTP transport. Stdio is the Cursor path.
 * Logs go to stderr.
 */

import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Request, Response } from "express";

import { createHttpClient } from "./client.js";
import { createChainpilotServer } from "./server.js";

function apiKeyFromHeader(header: string | undefined): string | undefined {
  if (!header?.trim()) return process.env.CHAINPILOT_API_KEY?.trim() || undefined;
  const bearer = /^Bearer\s+(\S+)\s*$/i.exec(header.trim());
  return bearer?.[1] ?? header.trim();
}

const port = Number(process.env.MCP_HTTP_PORT ?? "8787");
const host = "127.0.0.1";
const app = createMcpExpressApp({ host });

app.post("/mcp", async (req: Request, res: Response) => {
  const server = createChainpilotServer(
    createHttpClient({
      baseUrl: process.env.CHAINPILOT_BASE_URL?.trim() || "http://localhost:3000",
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
        scope: "chainpilot-mcp",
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

const httpServer = app.listen(port, host, () => {
  console.error(`ChainPilot MCP HTTP listening on http://${host}:${port}/mcp`);
});

httpServer.on("error", (error: NodeJS.ErrnoException) => {
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      scope: "chainpilot-mcp",
      route: "listen",
      code: error.code ?? error.name,
    }),
  );
  process.exit(1);
});
