#!/usr/bin/env node
/**
 * Cursor launches this file with node. It does not depend on the shell cwd.
 * stdout is reserved for the MCP protocol. This process only writes to stderr
 * when startup fails, then hands stdio to the TypeScript server.
 */

import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const mcpRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(mcpRoot, "..");

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (process.env[key] !== undefined) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile(join(repoRoot, ".env"));
loadEnvFile(join(repoRoot, ".env.local"));
loadEnvFile(join(mcpRoot, ".env"));

const tsx = join(mcpRoot, "node_modules", "tsx", "dist", "cli.mjs");
if (!existsSync(tsx)) {
  console.error(
    "ChainPilot MCP dependencies are missing. From the repo, run: npm install --prefix mcp",
  );
  process.exit(1);
}

const http = process.argv.includes("--http");
const entry = join(mcpRoot, "src", http ? "http.ts" : "stdio.ts");
const child = spawn(process.execPath, [tsx, entry], {
  cwd: mcpRoot,
  env: process.env,
  stdio: "inherit",
});

child.on("error", (error) => {
  console.error(error instanceof Error ? error.message : "Failed to start ChainPilot MCP.");
  process.exit(1);
});

let stopping = false;

function stop(signal) {
  if (stopping) return;
  stopping = true;
  if (!child.killed) child.kill(signal);
}

child.on("exit", (code) => {
  process.exit(code ?? (stopping ? 0 : 1));
});

process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));
