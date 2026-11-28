/**
 * Cursor / Claude Desktop entry. Logs go to stderr only.
 * stdout is the MCP protocol stream.
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { createHttpClientFromEnv } from "./client.js";
import { createChainpilotServer } from "./server.js";

const server = createChainpilotServer(createHttpClientFromEnv());
const transport = new StdioServerTransport();
await server.connect(transport);
