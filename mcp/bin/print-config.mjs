#!/usr/bin/env node
/**
 * Print the Cursor MCP config for this machine.
 * The API key is a placeholder. The full key is shown only once in Settings.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const launcher = join(dirname(fileURLToPath(import.meta.url)), "chainpilot-mcp.mjs");
const baseUrl = process.env.CHAINPILOT_BASE_URL?.trim() || "http://localhost:3000";
const publicUrl = process.env.CHAINPILOT_PUBLIC_URL?.trim() || baseUrl;

const config = {
  mcpServers: {
    chainpilot: {
      command: "node",
      args: [launcher],
      env: {
        CHAINPILOT_BASE_URL: baseUrl,
        CHAINPILOT_API_KEY: "cp_...",
        CHAINPILOT_PUBLIC_URL: publicUrl,
      },
    },
  },
};

process.stdout.write(`${JSON.stringify(config, null, 2)}\n`);
console.error(
  "Replace cp_... with the key from ChainPilot Settings → MCP. It is shown only once. Run npm run dev before asking Cursor to generate a contract.",
);
