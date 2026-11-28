#!/usr/bin/env node
/**
 * Print the Cursor MCP config for this machine.
 * The API key is a placeholder. The full key is shown only once in Settings.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const launcher = join(dirname(fileURLToPath(import.meta.url)), "avacore-mcp.mjs");
const baseUrl = process.env.AVACORE_BASE_URL?.trim() || "http://localhost:3000";
const publicUrl = process.env.AVACORE_PUBLIC_URL?.trim() || baseUrl;

const config = {
  mcpServers: {
    avacore: {
      command: "node",
      args: [launcher],
      env: {
        AVACORE_BASE_URL: baseUrl,
        AVACORE_API_KEY: "ac_...",
        AVACORE_PUBLIC_URL: publicUrl,
      },
    },
  },
};

process.stdout.write(`${JSON.stringify(config, null, 2)}\n`);
console.error(
  "Replace ac_... with the key from AvaCore Settings → MCP. It is shown only once. Run npm run dev before asking Cursor to generate a contract.",
);
