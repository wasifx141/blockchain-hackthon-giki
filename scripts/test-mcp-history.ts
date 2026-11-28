/**
 * Phase 1 checks that do not call a live model or a database.
 *
 * 1. Approval status decisions are idempotent.
 * 2. runChat restores priorMessages after the in-memory store is cleared.
 * 3. restoredLastContract is what the model sees on a follow-up.
 * 4. dropLastContract wins over restoredLastContract.
 *
 * Usage: npm run test:mcp-history
 */

import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { config as loadEnv } from "dotenv";

import {
  getChatSessionStore,
  runChat,
  setChatCompletionForTests,
  type ChatCompletionResult,
  type ProviderMessage,
} from "@/lib/ai";
import { getDb } from "@/lib/db";
import { generateApiKey } from "@/lib/mcp/crypto";
import { generateContract } from "@/lib/mcp/service";
import type { SimulationModel } from "@/lib/simulation/types";
import {
  compileSuccessStatus,
  decideComplete,
  decidePrepare,
  decidePrepRead,
} from "@/lib/mcp/transitions";

const source = readFileSync("fixtures/compile/SimpleVault.sol", "utf8");
const PRIOR_SOURCE = "contract VaultMarker { /* PRIOR_SOURCE_MARKER */ }";

const simulation: SimulationModel = {
  version: 1,
  contractName: "VaultMarker",
  summary: "SIM_MARKER_walkthrough",
  networkName: "Avalanche Fuji",
  tokenSymbol: "AVAX",
  standard: "Vault",
  leftActor: { label: "Depositor", sub: "deposits AVAX" },
  rightActor: { label: "Owner", sub: "pauses" },
  layers: [
    { fn: "deposit()", name: "Deposit", noteOpen: "open", notePaused: "gated" },
    { fn: "whenNotPaused", name: "Pause", noteOpen: "open", notePaused: "closed" },
    { fn: "withdraw()", name: "Withdraw", noteOpen: "owner", notePaused: "still open" },
  ],
  initialBalances: { user: 10, contract: 0 },
  steps: [
    {
      title: "Deposit",
      body: "The depositor sends AVAX.",
      flow: "deposit",
      paused: false,
      userBalance: 8,
      contractBalance: 2,
      tx: "deposit() · 2 AVAX",
    },
    {
      title: "Pause",
      body: "The owner pauses deposits.",
      flow: "pause",
      paused: true,
      userBalance: 8,
      contractBalance: 2,
      tx: "pause()",
    },
    {
      title: "Blocked",
      body: "A deposit while paused reverts.",
      flow: "blocked",
      paused: true,
      userBalance: 8,
      contractBalance: 2,
      tx: "deposit() · reverted",
    },
    {
      title: "Withdraw",
      body: "The owner withdraws.",
      flow: "withdraw",
      paused: true,
      userBalance: 8,
      contractBalance: 0,
      tx: "withdraw()",
    },
  ],
};

function fail(label: string, detail?: unknown): never {
  console.error(`FAIL  ${label}`);
  if (detail !== undefined) {
    console.error(typeof detail === "string" ? detail : JSON.stringify(detail, null, 2));
  }
  process.exit(1);
}

function ok(label: string): void {
  console.log(`PASS  ${label}`);
}

function assert(condition: unknown, label: string, detail?: unknown): void {
  if (!condition) fail(label, detail);
  ok(label);
}

function textOf(messages: ProviderMessage[]): string {
  return messages.map((message) => message.content).join("\n");
}

function testTransitions(): void {
  const future = new Date(Date.now() + 60_000);
  const past = new Date(Date.now() - 60_000);
  const now = new Date();

  assert(
    decidePrepare({
      status: "opened",
      hasCompile: true,
      hasToken: true,
      expiresAt: future,
      now,
    }).action === "reuse",
    "prepare reuses an unexpired opened link",
  );
  assert(
    decidePrepare({
      status: "awaiting_approval",
      hasCompile: true,
      hasToken: true,
      expiresAt: past,
      now,
    }).action === "mint",
    "prepare mints a new link after expiry",
  );
  assert(
    decidePrepare({
      status: "drafting",
      hasCompile: false,
      hasToken: false,
      expiresAt: null,
      now,
    }).action === "not_compiled",
    "prepare refuses a draft that has not compiled",
  );
  assert(
    decidePrepare({
      status: "deployed",
      hasCompile: true,
      hasToken: true,
      expiresAt: future,
      now,
    }).action === "already_deployed",
    "prepare does not move a deployed session backward",
  );

  assert(
    decidePrepRead({ status: "deployed", expiresAt: past, now }) === "noop",
    "an expired token does not rewrite a deployed session",
  );
  assert(
    decidePrepRead({ status: "awaiting_approval", expiresAt: future, now }) === "mark_opened",
    "the first open marks the session opened",
  );
  assert(
    decidePrepRead({ status: "opened", expiresAt: future, now }) === "noop",
    "opening the link again does not write",
  );
  assert(
    decidePrepRead({ status: "opened", expiresAt: past, now }) === "expired",
    "an expired open link is expired",
  );

  assert(
    decideComplete({
      status: "deployed",
      expiresAt: past,
      now,
      linkedDeploymentId: "a",
      requestedDeploymentId: "a",
      deploymentExists: true,
    }) === "idempotent",
    "completing the same deployment again is a no-op",
  );
  assert(
    decideComplete({
      status: "deployed",
      expiresAt: future,
      now,
      linkedDeploymentId: "a",
      requestedDeploymentId: "b",
      deploymentExists: true,
    }) === "conflict",
    "a different deployment id is refused",
  );
  assert(
    decideComplete({
      status: "opened",
      expiresAt: future,
      now,
      linkedDeploymentId: null,
      requestedDeploymentId: "a",
      deploymentExists: false,
    }) === "missing_deployment",
    "a missing deployment is not a server error",
  );
  assert(
    decideComplete({
      status: "opened",
      expiresAt: past,
      now,
      linkedDeploymentId: null,
      requestedDeploymentId: "a",
      deploymentExists: true,
    }) === "expired",
    "an expired token cannot be completed",
  );
  assert(
    decideComplete({
      status: "opened",
      expiresAt: future,
      now,
      linkedDeploymentId: null,
      requestedDeploymentId: "a",
      deploymentExists: true,
    }) === "link",
    "a fresh token links the deployment",
  );

  assert(compileSuccessStatus("opened") === "opened", "compile keeps an opened approval");
  assert(compileSuccessStatus("drafting") === "compiled", "compile advances a draft");
  assert(
    compileSuccessStatus("deployed") === "deployed",
    "compile success does not leave deployed",
  );
}

async function testHistoryRestore(): Promise<void> {
  const seen: ProviderMessage[][] = [];
  const queue: unknown[] = [
    {
      message: "Which network should this vault use?",
      readyToCompile: false,
    },
    {
      message: "Fuji works. I’ll draft the vault next.",
      readyToCompile: false,
    },
    {
      message: "Added a withdraw fee to the vault.",
      readyToCompile: true,
      contractSource: source,
      contractName: "SimpleVault",
      chainId: 43113,
      summary: "SIM_MARKER_walkthrough",
      simulation,
    },
    {
      message: "Cleared.",
      readyToCompile: false,
    },
  ];

  setChatCompletionForTests(async (options): Promise<ChatCompletionResult> => {
    seen.push(options.messages.map((message) => ({ ...message })));
    const next = queue.shift();
    if (!next) fail("model was called more times than scripted", seen.length);
    return {
      content: JSON.stringify(next),
      model: "test",
      usedJsonResponseFormat: true,
    };
  });

  const sessionId = randomUUID();
  const store = getChatSessionStore();
  store.clear();

  const first = await runChat({
    sessionId,
    message: "Create a vault where people can deposit and the owner can pause deposits.",
  });
  assert(first.readyToCompile === false, "first turn asks a question");
  assert(seen.length === 1, "first turn called the model once");
  assert(
    seen[0]?.length === 2 && seen[0][1]?.role === "user",
    "first turn sent only the new user message",
    seen[0]?.map((message) => message.role),
  );
  assert(
    seen[0]?.[1]?.content.includes("Create a vault"),
    "first user message reached the model",
  );

  const prior = store.getTrimmedHistory(sessionId).map((message) => ({
    role: message.role,
    content: message.content,
  }));
  store.clear();
  assert(store.get(sessionId) === undefined, "clearing the store drops the session");

  const second = await runChat({
    sessionId,
    message: "Use Avalanche Fuji",
    priorMessages: prior,
  });
  assert(second.readyToCompile === false, "follow-up can still ask for more");
  const secondCall = seen[1] ?? [];
  assert(secondCall.length === 4, "follow-up included restored history plus the new message", secondCall.map((m) => m.role));
  assert(secondCall[1]?.content.includes("Create a vault"), "restored first user turn");
  assert(
    secondCall[2]?.role === "assistant" && secondCall[2].content.includes("Which network"),
    "restored assistant question",
  );
  assert(
    secondCall[3]?.role === "user" && secondCall[3].content.includes("Use Avalanche Fuji"),
    "new reply was appended after the restored turns",
  );

  const priorAfterSecond = store.getTrimmedHistory(sessionId).map((message) => ({
    role: message.role,
    content: message.content,
  }));
  store.clear();

  const third = await runChat({
    sessionId,
    message: "add a withdraw fee",
    priorMessages: priorAfterSecond,
    restoredLastContract: {
      contractSource: PRIOR_SOURCE,
      contractName: "VaultMarker",
      chainId: 43113,
      summary: "Prior vault before the fee",
      simulation,
    },
  });
  const thirdCall = seen[2] ?? [];
  const thirdText = textOf(thirdCall);
  assert(
    thirdText.includes("PRIOR_SOURCE_MARKER"),
    "revision turn included the restored contract source",
  );
  assert(
    thirdCall[0]?.content.includes("Session: a prior contract exists") &&
      thirdCall[0].content.includes("VaultMarker") &&
      thirdCall[0].content.includes("Prior vault before the fee"),
    "system prompt was built from the restored snapshot",
  );
  assert(third.readyToCompile === true, "ready stub passed the compile gate");
  assert(third.contractName === "SimpleVault", "stub replaced the contract name");
  assert(
    third.simulation?.summary === "SIM_MARKER_walkthrough",
    "returned simulation matches the stub",
    third.simulation?.summary,
  );
  const saved = store.get(sessionId)?.lastContract;
  assert(
    saved?.simulation?.summary === "SIM_MARKER_walkthrough",
    "session snapshot kept the simulation from the stub",
  );

  store.clear();
  await runChat({
    sessionId: randomUUID(),
    message: "hello",
    dropLastContract: true,
    restoredLastContract: {
      contractSource: PRIOR_SOURCE,
      contractName: "VaultMarker",
      chainId: 43113,
      summary: "Should be ignored",
    },
  });
  const dropped = seen[3] ?? [];
  assert(
    dropped[0]?.content.includes("Session: no prior contract yet."),
    "dropLastContract ignores the restored snapshot",
  );
  assert(
    !textOf(dropped).includes("PRIOR_SOURCE_MARKER"),
    "ignored snapshot source was not sent to the model",
  );
}

function modelResult(payload: unknown): ChatCompletionResult {
  return {
    content: JSON.stringify(payload),
    model: "test",
    usedJsonResponseFormat: true,
  };
}

async function testGenerateRouteSurvivesRestart(): Promise<void> {
  loadEnv({ path: ".env.local" });
  loadEnv({ path: ".env" });
  const minted = generateApiKey();
  const db = getDb();
  const user = await db.user.create({
    data: {
      email: `mcp-history-${Date.now()}@test.local`,
      emailVerifiedAt: new Date(),
    },
  });
  const key = await db.mcpApiKey.create({
    data: {
      userId: user.id,
      label: "mcp-history-test",
      keyPrefix: minted.prefix,
      keyHash: minted.hash,
    },
  });

  const seen: string[] = [];
  let calls = 0;
  setChatCompletionForTests(async (options) => {
    calls += 1;
    seen.push(options.messages.map((message) => message.content).join("\n"));
    if (calls === 1) {
      return modelResult({
        message: "Which network should this vault use?",
        readyToCompile: false,
      });
    }
    return modelResult({
      message: "The vault is ready.",
      readyToCompile: true,
      contractSource: source,
      contractName: "SimpleVault",
      chainId: 43113,
      summary: "SIM_MARKER_walkthrough",
      simulation,
    });
  });

  const authed = (body: Record<string, unknown>) =>
    new Request("http://local.test/api/mcp/generate", {
      method: "POST",
      headers: {
        authorization: `Bearer ${minted.plaintext}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });

  try {
    const first = await generateContract(
      authed({ message: "Create a vault where people can deposit." }),
    );
    assert(first.body.status === "needs_input", "route asks which network");
    const sessionId = first.body.sessionId;
    assert(typeof sessionId === "string" && sessionId.length > 0, "route returned a session id");
    if (!sessionId) return;

    getChatSessionStore().clear();

    const second = await generateContract(
      authed({ sessionId, message: "Use Avalanche Fuji" }),
    );
    assert(second.body.status === "ok", "reply after a restart generates the contract", second.body);
    assert(
      second.body.data?.hasSimulation === true,
      "generate route saved a simulation flag",
    );
    assert(
      seen[1]?.includes("Create a vault") &&
        seen[1].includes("Which network") &&
        seen[1].includes("Use Avalanche Fuji"),
      "second tool call reloaded the saved transcript",
    );

    const row = await getDb().mcpPrepSession.findUnique({ where: { id: sessionId } });
    const stored = row?.simulation;
    const summary =
      stored && typeof stored === "object" && !Array.isArray(stored)
        ? (stored as { summary?: string }).summary
        : undefined;
    assert(summary === "SIM_MARKER_walkthrough", "simulation JSON is stored on the session", summary);
    assert(
      row?.contractName === "SimpleVault" && row.chainId === 43113,
      "ready contract name and chain are stored",
    );
  } finally {
    await getDb().mcpApiKey.delete({ where: { id: key.id } });
  }
}

async function main(): Promise<void> {
  console.log("AvaCore MCP history restore");
  try {
    testTransitions();
    await testHistoryRestore();
    await testGenerateRouteSurvivesRestart();
  } finally {
    setChatCompletionForTests(null);
    getChatSessionStore().clear();
  }
  console.log("\nAll MCP history checks passed.");
}

main().catch((error: unknown) => {
  setChatCompletionForTests(null);
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
