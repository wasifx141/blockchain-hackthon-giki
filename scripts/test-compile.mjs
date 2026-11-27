#!/usr/bin/env node
/**
 * Phase 3 compile pipeline smoke test.
 *
 * Runs in-process checks via tsx (no Next server required).
 * Optionally hits the HTTP route when COMPILE_URL is set.
 *
 * Usage:
 *   npm run test:compile
 *   COMPILE_URL=http://localhost:3000/api/compile npm run test:compile
 */

import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const fixturePath = join(root, "fixtures/compile/SimpleVault.sol");
const compileUrl = process.env.COMPILE_URL?.trim() || "";

function fail(label, detail) {
  console.error(`FAIL  ${label}`);
  if (detail) {
    console.error(typeof detail === "string" ? detail : detail);
  }
  process.exitCode = 1;
}

function ok(label, extra = "") {
  console.log(`PASS  ${label}${extra ? ` — ${extra}` : ""}`);
}

function runInProcessViaTsx() {
  const helper = `
import { readFileSync } from "node:fs";
import { runCompilePipeline } from "./lib/pipeline/run-compile-pipeline.ts";
import { PipelineError } from "./lib/pipeline/errors.ts";

const source = readFileSync("./fixtures/compile/SimpleVault.sol", "utf8");

const result = runCompilePipeline({
  source,
  contractName: "SimpleVault",
  chainId: 43113,
});
if (!result.success || !result.bytecode?.startsWith("0x")) {
  console.error(JSON.stringify(result, null, 2));
  process.exit(1);
}
console.log(
  "PASS  in-process SimpleVault compile — bytecode=" +
    result.bytecode.length +
    " chars, abi=" +
    result.abi.length +
    " items",
);

try {
  runCompilePipeline({ source, contractName: "SimpleVault", chainId: 1 });
  console.error("FAIL  unsupported chain should throw");
  process.exit(1);
} catch (error) {
  if (!(error instanceof PipelineError) || error.code !== "UNSUPPORTED_CHAIN") {
    console.error(error);
    process.exit(1);
  }
  console.log("PASS  unsupported chain refused — UNSUPPORTED_CHAIN");
}

const dangerous = source.replace(
  "fallback() external payable {",
  "function boom() external { selfdestruct(payable(msg.sender)); }\\n    fallback() external payable {",
);
try {
  runCompilePipeline({
    source: dangerous,
    contractName: "SimpleVault",
    chainId: 43113,
  });
  console.error("FAIL  selfdestruct source should throw");
  process.exit(1);
} catch (error) {
  if (!(error instanceof PipelineError) || error.code !== "VALIDATION_FAILED") {
    console.error(error);
    process.exit(1);
  }
  console.log("PASS  selfdestruct rejected — VALIDATION_FAILED");
}
`;

  const result = spawnSync("npx", ["--yes", "tsx", "-e", helper], {
    cwd: root,
    encoding: "utf8",
  });

  process.stdout.write(result.stdout || "");
  process.stderr.write(result.stderr || "");
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
  }
}

async function runHttp() {
  const source = readFileSync(fixturePath, "utf8");
  const body = {
    source,
    contractName: "SimpleVault",
    chainId: 43_113,
  };

  const res = await fetch(compileUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();

  if (res.status !== 200 || json.success !== true) {
    fail(`HTTP compile ${compileUrl}`, JSON.stringify(json, null, 2));
    return;
  }
  ok(
    `HTTP compile ${compileUrl}`,
    `status=${res.status} bytecode=${json.bytecode?.length ?? 0}`,
  );

  const badChain = await fetch(compileUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, chainId: 1 }),
  });
  const badJson = await badChain.json();
  if (badJson.success === false && badJson.code === "UNSUPPORTED_CHAIN") {
    ok("HTTP unsupported chain", badJson.code);
  } else {
    fail("HTTP unsupported chain", JSON.stringify(badJson, null, 2));
  }
}

async function main() {
  console.log("ChainPilot compile smoke test");
  console.log(`fixture: ${fixturePath}`);

  runInProcessViaTsx();
  if (process.exitCode && process.exitCode !== 0) {
    console.error("\nCompile smoke test failed.");
    process.exit(process.exitCode);
  }

  if (compileUrl) {
    try {
      await runHttp();
    } catch (error) {
      fail("HTTP compile", error);
    }
  } else {
    console.log(
      "SKIP  HTTP compile (set COMPILE_URL=http://localhost:3000/api/compile to enable)",
    );
  }

  if (process.exitCode && process.exitCode !== 0) {
    console.error("\nCompile smoke test failed.");
    process.exit(process.exitCode);
  }

  console.log("\nAll compile smoke checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
