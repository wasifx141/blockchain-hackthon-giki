#!/usr/bin/env node
/**
 * Runs the TypeScript smoke test with the local tsx binary.
 * Usage from the repo root: node mcp/scripts/smoke.mjs
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const mcpRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const tsx = join(mcpRoot, "node_modules", "tsx", "dist", "cli.mjs");

if (!existsSync(tsx)) {
  console.error("MCP dependencies are missing. Run: npm install --prefix mcp");
  process.exit(1);
}

const result = spawnSync(process.execPath, [tsx, join(mcpRoot, "scripts", "smoke.ts")], {
  cwd: mcpRoot,
  stdio: "inherit",
});

process.exit(result.status ?? 1);
