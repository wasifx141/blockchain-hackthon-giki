#!/usr/bin/env node
/**
 * Phase 5 — contract simulation smoke checks (no wallet / AI required).
 *
 * Usage:
 *   npm run test:simulation
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

function fail(label, detail) {
  console.error(`FAIL  ${label}`);
  if (detail) console.error(detail);
  process.exitCode = 1;
}

function ok(label, extra = "") {
  console.log(`PASS  ${label}${extra ? ` — ${extra}` : ""}`);
}

function assertNoDummyUi() {
  const page = readFileSync(
    join(root, "app/(workspace)/simulate/page.tsx"),
    "utf8",
  );
  const stage = readFileSync(
    join(root, "components/simulation/contract-stage.tsx"),
    "utf8",
  );
  if (page.includes("CommunityVault") && !page.includes("Never shows")) {
    fail("simulate page still has CommunityVault demo content");
    return;
  }
  if (/const steps:\s*Step\[\]/.test(page)) {
    fail("simulate page still has hardcoded steps array");
    return;
  }
  if (stage.includes("CommunityVault") || stage.includes("0x3B8e")) {
    fail("contract-stage still has hardcoded CommunityVault labels");
    return;
  }
  ok("no dummy CommunityVault UI");
}

function assertSchemaAndMigration() {
  const schema = readFileSync(join(root, "prisma/schema.prisma"), "utf8");
  if (!/simulation\s+Json\?/.test(schema)) {
    fail("prisma schema missing simulation Json?");
    return;
  }
  const migration = readFileSync(
    join(
      root,
      "prisma/migrations/20261128120000_add_deployment_simulation/migration.sql",
    ),
    "utf8",
  );
  if (!migration.includes('"simulation"')) {
    fail("migration missing simulation column");
    return;
  }
  ok("prisma simulation column + migration");
}

function assertWiringSnippets() {
  const checks = [
    [
      "components/deploy-panel.tsx",
      /simulation:\s*draft\.simulation/,
      "deploy POST persists draft.simulation",
    ],
    [
      "components/deploy-panel.tsx",
      /simulateContractDeploy/,
      "gas dry-run still present",
    ],
    [
      "components/deploy-success-card.tsx",
      /simulate\?deploymentId=/,
      "success card links to simulation",
    ],
    [
      "components/deployment-detail-sheet.tsx",
      /simulate\?deploymentId=/,
      "detail sheet links to simulation",
    ],
    [
      "lib/ai/parse-model-json.ts",
      /normalizeSimulationModel/,
      "chat parser soft-attaches simulation",
    ],
    [
      "prompts/contract-generator.md",
      /"simulation"/,
      "generator prompt requires simulation",
    ],
  ];

  for (const [file, re, label] of checks) {
    const text = readFileSync(join(root, file), "utf8");
    if (!re.test(text)) {
      fail(label, `pattern ${re} not found in ${file}`);
      return;
    }
    ok(label);
  }
}

function runInProcessViaTsx() {
  const helper = `
import { normalizeSimulationModel } from "./lib/simulation/parse.ts";
import { parseModelChatJson } from "./lib/ai/parse-model-json.ts";
import { readFileSync } from "node:fs";

const tipJarSim = {
  version: 1,
  contractName: "TipJar",
  summary: "Native AVAX tip jar with pausable deposits and owner withdraw.",
  networkName: "Avalanche Fuji",
  tokenSymbol: "AVAX",
  standard: "Tip jar",
  leftActor: { label: "Contributor", sub: "tips AVAX" },
  rightActor: { label: "Owner", sub: "withdraws" },
  layers: [
    { fn: "tip()", name: "Tip ingress", noteOpen: "open", notePaused: "gated" },
    { fn: "whenNotPaused", name: "Pause gate", noteOpen: "open", notePaused: "closed by owner" },
    { fn: "withdraw()", name: "Owner withdraw", noteOpen: "onlyOwner", notePaused: "still callable" },
  ],
  initialBalances: { user: 12, contract: 0 },
  steps: [
    {
      title: "Contributor tips 2 AVAX",
      body: "tip() moves 2 AVAX from the contributor into the jar.",
      flow: "deposit",
      paused: false,
      userBalance: 10,
      contractBalance: 2,
      tx: "tip() · 2.00 AVAX",
      flowLabel: "+2 AVAX",
    },
    {
      title: "Owner pauses deposits",
      body: "Owner calls pause().",
      flow: "pause",
      paused: true,
      userBalance: 10,
      contractBalance: 2,
      tx: "pause() · onlyOwner",
    },
    {
      title: "Tip while paused reverts",
      body: "Contributor tries tip() again.",
      flow: "blocked",
      paused: true,
      userBalance: 10,
      contractBalance: 2,
      tx: "tip() · reverted: paused",
    },
    {
      title: "Owner withdraws while paused",
      body: "withdraw() has no pause check.",
      flow: "withdraw",
      paused: true,
      userBalance: 10,
      contractBalance: 0,
      tx: "withdraw() · 2.00 AVAX",
    },
    {
      title: "Final state",
      body: "Jar is empty.",
      flow: "none",
      paused: true,
      userBalance: 10,
      contractBalance: 0,
      tx: "state · settled",
    },
  ],
};

const good = normalizeSimulationModel(tipJarSim);
if (!good) {
  console.error("expected TipJar simulation to normalize");
  process.exit(1);
}
if (good.steps.length !== 5) {
  console.error("expected 5 steps, got", good.steps.length);
  process.exit(1);
}
const withdraw = good.steps.find((s) => s.flow === "withdraw");
if (!withdraw || withdraw.contractBalance !== 0 || !withdraw.paused) {
  console.error("withdraw step must empty jar while paused (owner withdraw)");
  process.exit(1);
}
console.log("PASS  normalize TipJar simulation — " + good.steps.length + " steps");

const softFails = [
  null,
  undefined,
  {},
  { ...tipJarSim, version: 2 },
  { ...tipJarSim, steps: [] },
  { ...tipJarSim, layers: tipJarSim.layers.slice(0, 2) },
  { ...tipJarSim, steps: [{ ...tipJarSim.steps[0], flow: "mint" }] },
];
for (const bad of softFails) {
  if (normalizeSimulationModel(bad) !== null) {
    console.error("expected soft-fail null for", JSON.stringify(bad)?.slice(0, 80));
    process.exit(1);
  }
}
console.log("PASS  normalize soft-fail cases");

const chatPayload = {
  message: "Generating TipJar.",
  readyToCompile: true,
  contractName: "TipJar",
  chainId: 43113,
  summary: tipJarSim.summary,
  contractSource: "pragma solidity ^0.8.24; contract TipJar {}",
  simulation: tipJarSim,
};
const parsed = parseModelChatJson(JSON.stringify(chatPayload));
if (!parsed.simulation || parsed.simulation.contractName !== "TipJar") {
  console.error("parseModelChatJson did not attach simulation");
  process.exit(1);
}
console.log("PASS  parseModelChatJson attaches simulation");

const withoutSim = parseModelChatJson(
  JSON.stringify({
    message: "ok",
    readyToCompile: true,
    contractName: "TipJar",
    chainId: 43113,
    summary: "x",
    contractSource: "pragma solidity ^0.8.24; contract TipJar {}",
    simulation: { version: 1, broken: true },
  }),
);
if (withoutSim.simulation) {
  console.error("invalid simulation should soft-fail omit");
  process.exit(1);
}
console.log("PASS  parseModelChatJson soft-omits invalid simulation");

// Prompt few-shot 2 must remain valid JSON with simulation.
const prompt = readFileSync("./prompts/contract-generator.md", "utf8");
const marker = "Assistant:\\n";
const idx = prompt.lastIndexOf(marker);
if (idx < 0) {
  console.error("could not find few-shot Assistant JSON");
  process.exit(1);
}
const jsonLine = prompt.slice(idx + marker.length).trim().split("\\n")[0];
let fewShot;
try {
  fewShot = JSON.parse(jsonLine);
} catch (e) {
  console.error("few-shot 2 is not valid JSON", e);
  process.exit(1);
}
const fewSim = normalizeSimulationModel(fewShot.simulation);
if (!fewShot.readyToCompile || !fewSim) {
  console.error("few-shot 2 missing valid simulation");
  process.exit(1);
}
if (fewSim.layers[0].fn !== "tip()") {
  console.error("few-shot simulation should use tip() not deposit()");
  process.exit(1);
}
console.log("PASS  prompt few-shot TipJar simulation parses");
`;

  const result = spawnSync("npx", ["--yes", "tsx", "-e", helper], {
    cwd: root,
    encoding: "utf8",
  });

  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) {
    fail("in-process simulation checks", `exit ${result.status}`);
  }
}

assertNoDummyUi();
assertSchemaAndMigration();
assertWiringSnippets();
runInProcessViaTsx();

if (process.exitCode && process.exitCode !== 0) {
  console.error("\nSimulation verification failed.");
  process.exit(process.exitCode);
}
console.log("\nAll simulation verification checks passed.");
