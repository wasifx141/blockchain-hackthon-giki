/**
 * Smoke test for the ChainPilot MCP tools.
 * Uses a fake app. Does not call a live model.
 *
 * Usage: node mcp/scripts/smoke.mjs
 */

import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { createHttpClient, type ChainpilotClient, type GenerateInput } from "../src/client.js";
import { rejectedApiKey, unreachable } from "../src/copy.js";
import { createChainpilotServer } from "../src/server.js";
import {
  compileContract,
  confirmAndDeploy,
  explainContract,
  generateContract,
  getIntegrationPack,
  prepareDeployment,
} from "../src/tools.js";
import type { McpEnvelope } from "../src/types.js";

const UNSUPPORTED =
  "ChainPilot can’t deploy there. Choose one: Avalanche Fuji (43113, testnet), Ethereum Sepolia (11155111, testnet), Base Sepolia (84532, testnet), or Avalanche C-Chain (43114, mainnet, real AVAX).";
const COMPILE_RETRY =
  "Call generate_contract once with the same sessionId and retryCompile: true.";
const COMPILE_STOP = "Wait for the user. Do not call generate with retryCompile.";
const SESSION = "11111111-1111-4111-8111-111111111111";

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

function envelope(partial: Omit<McpEnvelope, "ok"> & { ok?: boolean }): McpEnvelope {
  return { ok: partial.status === "ok", ...partial };
}

class FakeClient implements ChainpilotClient {
  readonly generateCalls: GenerateInput[] = [];

  listChains(): Promise<McpEnvelope> {
    return Promise.resolve(
      envelope({
        status: "ok",
        userMessage: "ChainPilot can prepare a deployment on Fuji.",
        nextStep: "If the user has not chosen a network, ask them to pick one, then call generate_contract.",
        data: { chains: [{ id: 43113, name: "Avalanche Fuji Testnet", isTestnet: true }] },
      }),
    );
  }

  generate(input: GenerateInput): Promise<McpEnvelope> {
    this.generateCalls.push(input);
    if (/polygon|ethereum mainnet/i.test(input.message)) {
      return Promise.resolve(
        envelope({
          status: "needs_input",
          sessionId: input.sessionId ?? SESSION,
          userMessage: UNSUPPORTED,
          nextStep: "Ask them to pick one and call generate_contract with the same sessionId.",
          data: { supportedChains: [{ id: 43113, name: "Avalanche Fuji Testnet" }] },
        }),
      );
    }
    if (!input.sessionId) {
      return Promise.resolve(
        envelope({
          status: "needs_input",
          sessionId: SESSION,
          userMessage: "Which network should this vault use?",
          nextStep: "Ask that question, then call generate_contract again with the same sessionId.",
        }),
      );
    }
    return Promise.resolve(
      envelope({
        status: "ok",
        sessionId: input.sessionId,
        userMessage: "The vault is ready to compile.",
        nextStep: "Call compile_contract with this sessionId.",
        data: {
          contractName: "SimpleVault",
          chainId: 43113,
          chainName: "Avalanche Fuji Testnet",
          hasSimulation: true,
          simulation: {
            summary: "Deposits can be paused by the owner.",
            steps: [{ title: "Deposit", body: "A user deposits AVAX." }],
          },
        },
      }),
    );
  }

  compile(sessionId: string): Promise<McpEnvelope> {
    if (sessionId === "missing") {
      return Promise.resolve(
        envelope({
          status: "failed",
          userMessage: "I don’t have a draft with that session. Start again by describing the contract.",
          nextStep: "Call generate_contract without a sessionId.",
        }),
      );
    }
    if (sessionId === "compile-once") {
      return Promise.resolve(
        envelope({
          status: "failed",
          sessionId,
          userMessage:
            "The contract did not compile. ParserError: missing semicolon. I can regenerate it once with that error attached.",
          nextStep: COMPILE_RETRY,
        }),
      );
    }
    if (sessionId === "compile-twice") {
      return Promise.resolve(
        envelope({
          status: "failed",
          sessionId,
          userMessage:
            "It still doesn’t compile. ParserError: missing semicolon. Tell me what to change and I’ll start a new draft. I won’t retry the same error again.",
          nextStep: COMPILE_STOP,
        }),
      );
    }
    return Promise.resolve(
      envelope({
        status: "ok",
        sessionId,
        userMessage: "SimpleVault compiled for Avalanche Fuji Testnet.",
        nextStep:
          "Show a short summary and ask them to reply yes to deploy. When they agree, call confirm_and_deploy with confirmed=true.",
      }),
    );
  }

  prepare(sessionId: string): Promise<McpEnvelope> {
    if (sessionId === "expired") {
      return Promise.resolve(
        envelope({
          status: "expired",
          sessionId,
          userMessage:
            "This approval link is no longer valid. Ask for a new one and I’ll prepare a fresh link.",
          nextStep: "Call prepare_deployment with this sessionId.",
        }),
      );
    }
    return Promise.resolve(
      envelope({
        status: "ok",
        sessionId,
        userMessage:
          "Optional browser approval link: http://localhost:3000/deploy?prep=token. Prefer asking the user to reply “yes, deploy” in Cursor, then call confirm_and_deploy.",
        nextStep:
          "If they agree in chat, call confirm_and_deploy with confirmed=true.",
        data: { approvalUrl: "http://localhost:3000/deploy?prep=token" },
      }),
    );
  }

  confirmDeploy(input: {
    sessionId: string;
    confirmed: boolean;
    confirmMainnet?: boolean;
  }): Promise<McpEnvelope> {
    if (!input.confirmed) {
      return Promise.resolve(
        envelope({
          status: "needs_input",
          sessionId: input.sessionId,
          userMessage:
            "I won’t deploy until you explicitly agree. Reply something like “yes, deploy”.",
          nextStep:
            "When the user clearly agrees, call confirm_and_deploy with confirmed=true.",
        }),
      );
    }
    return Promise.resolve(
      envelope({
        status: "ok",
        sessionId: input.sessionId,
        userMessage:
          "SimpleVault deployed at 0x1111111111111111111111111111111111111111.",
        nextStep: "Call get_integration_pack with this sessionId.",
        data: {
          address: "0x1111111111111111111111111111111111111111",
          txHash: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          chainId: 43113,
        },
      }),
    );
  }

  status(sessionId: string): Promise<McpEnvelope> {
    if (sessionId === "explained") {
      return Promise.resolve(
        envelope({
          status: "ok",
          sessionId,
          userMessage: "SimpleVault is generated and still needs a compile.",
          nextStep: "Call compile_contract with this sessionId.",
          data: {
            sessionStatus: "drafting",
            contractName: "SimpleVault",
            chainName: "Avalanche Fuji Testnet",
            summary: "People deposit AVAX. The owner can pause deposits.",
            simulation: null,
          },
        }),
      );
    }
    if (sessionId === "walkthrough") {
      return Promise.resolve(
        envelope({
          status: "ok",
          sessionId,
          userMessage: "Ready.",
          nextStep: "Call compile_contract with this sessionId.",
          data: {
            sessionStatus: "drafting",
            contractName: "SimpleVault",
            summary: "Pausable vault.",
            simulation: {
              steps: [{ title: "Deposit", body: "A user sends AVAX." }],
            },
          },
        }),
      );
    }
    return Promise.resolve(
      envelope({
        status: "needs_input",
        sessionId,
        userMessage: "This draft is empty. Tell me what the contract should do.",
        nextStep: "Call generate_contract with this sessionId and the user’s description.",
      }),
    );
  }

  pack(sessionId: string): Promise<McpEnvelope> {
    return Promise.resolve(
      envelope({
        status: "ok",
        sessionId,
        userMessage: "Waiting for the wallet.",
        nextStep: "Do not invent an address.",
        data: { approvalUrl: "http://localhost:3000/deploy?prep=token" },
      }),
    );
  }
}

class BrokenClient implements ChainpilotClient {
  constructor(private readonly body: McpEnvelope) {}
  listChains(): Promise<McpEnvelope> {
    return Promise.resolve(this.body);
  }
  generate(): Promise<McpEnvelope> {
    return Promise.resolve(this.body);
  }
  compile(): Promise<McpEnvelope> {
    return Promise.resolve(this.body);
  }
  prepare(): Promise<McpEnvelope> {
    return Promise.resolve(this.body);
  }
  confirmDeploy(): Promise<McpEnvelope> {
    return Promise.resolve(this.body);
  }
  status(): Promise<McpEnvelope> {
    return Promise.resolve(this.body);
  }
  pack(): Promise<McpEnvelope> {
    return Promise.resolve(this.body);
  }
}

async function testHappyPath(fake: FakeClient): Promise<void> {
  const first = await generateContract(fake, {
    message: "Create a vault where people can deposit and the owner can pause deposits.",
  });
  assert(first.status === "needs_input", "first generate asks for a missing detail");
  assert(first.sessionId === SESSION, "first generate returns a session id");
  assert(
    first.nextStep.includes("same sessionId"),
    "first generate tells the assistant to reuse the session",
    first.nextStep,
  );

  const second = await generateContract(fake, {
    message: "Use Avalanche Fuji",
    sessionId: first.sessionId,
  });
  assert(second.status === "ok", "reply generates the contract");
  assert(second.data?.contractName === "SimpleVault", "generate returns the contract name");
  assert(second.data?.chainId === 43113, "generate returns the chain");
  assert(
    second.data?.simulation && typeof second.data.simulation === "object",
    "generate returns a simulation object",
  );
  assert(
    fake.generateCalls[1]?.sessionId === SESSION,
    "second generate reuses the session id so the app can reload history",
    fake.generateCalls.map((call) => call.sessionId ?? null),
  );

  const compiled = await compileContract(fake, SESSION);
  assert(compiled.status === "ok", "compile succeeds on the happy path");
  assert(
    compiled.nextStep.includes("confirm_and_deploy"),
    "compile points at confirm_and_deploy",
    compiled.nextStep,
  );
  const refused = await confirmAndDeploy(fake, {
    sessionId: SESSION,
    confirmed: false,
  });
  assert(
    refused.status === "needs_input",
    "confirm_and_deploy without agreement asks the user",
  );
  const deployed = await confirmAndDeploy(fake, {
    sessionId: SESSION,
    confirmed: true,
  });
  assert(deployed.status === "ok", "confirm_and_deploy succeeds after agreement");
  assert(
    typeof deployed.data?.address === "string",
    "confirm_and_deploy returns an address",
    deployed.data,
  );
  const prepared = await prepareDeployment(fake, SESSION);
  assert(
    prepared.data?.approvalUrl === "http://localhost:3000/deploy?prep=token",
    "prepare still returns an optional approval URL",
    prepared.data,
  );
}

async function testFailures(fake: FakeClient): Promise<void> {
  const empty = await generateContract(fake, { message: "   " });
  assert(
    empty.userMessage.includes("Tell me what the contract should do") &&
      empty.userMessage.includes("Fuji is the usual testnet"),
    "empty generate asks for the contract and network",
    empty.userMessage,
  );
  assert(
    empty.nextStep.includes("generate_contract with their answer"),
    "empty generate tells the assistant what to call next",
    empty.nextStep,
  );

  const missing = await compileContract(fake, "missing");
  assert(
    missing.userMessage.includes("don’t have a draft"),
    "missing session is explained in plain language",
    missing.userMessage,
  );
  assert(
    missing.nextStep.includes("without a sessionId"),
    "missing session tells the assistant to start over",
    missing.nextStep,
  );

  const unknown = await generateContract(fake, {
    message: "Deploy this on Polygon",
    sessionId: SESSION,
  });
  assert(unknown.userMessage === UNSUPPORTED, "unsupported chain lists the real choices", unknown.userMessage);
  assert(
    unknown.nextStep.includes("same sessionId"),
    "unsupported chain asks for a new choice on the same session",
  );

  const once = await compileContract(fake, "compile-once");
  assert(once.userMessage.includes("did not compile"), "first compile failure is specific");
  assert(once.nextStep === COMPILE_RETRY, "first compile failure offers one regenerate", once.nextStep);

  const twice = await compileContract(fake, "compile-twice");
  assert(twice.userMessage.includes("still doesn’t compile"), "second compile failure stops the loop");
  assert(twice.nextStep === COMPILE_STOP, "second compile failure refuses another retry", twice.nextStep);

  const expired = await prepareDeployment(fake, "expired");
  assert(expired.status === "expired", "expired approval is its own status");
  assert(
    expired.userMessage.includes("no longer valid"),
    "expired link tells the user to ask for a fresh one",
  );
  assert(
    expired.nextStep.includes("prepare_deployment"),
    "expired link tells the assistant how to refresh it",
  );

  const down = await generateContract(
    new BrokenClient(unreachable("http://127.0.0.1:9")),
    { message: "Make a vault on Fuji" },
  );
  assert(
    down.userMessage.includes("isn’t reachable") && down.userMessage.includes("npm run dev"),
    "a down app tells the user to start it",
    down.userMessage,
  );
  assert(down.nextStep.includes("Retry the same tool call"), "a down app says to retry", down.nextStep);

  const rejected = await generateContract(new BrokenClient(rejectedApiKey()), {
    message: "Make a vault on Fuji",
  });
  assert(
    rejected.userMessage.includes("API key was rejected"),
    "a rejected key tells the user to generate a new one",
  );
  assert(rejected.nextStep.includes("Do not guess a key"), "a rejected key stops the assistant");
}

async function testExplain(fake: FakeClient): Promise<void> {
  const empty = await explainContract(fake, undefined);
  assert(empty.status === "needs_input", "explain without a draft asks for the idea");

  const noWalk = await explainContract(fake, "explained");
  assert(noWalk.userMessage.includes("People deposit AVAX"), "explain includes the summary");
  assert(
    noWalk.userMessage.includes("walkthrough was not generated"),
    "explain says so when simulation is missing",
  );

  const withSteps = await explainContract(fake, "walkthrough");
  assert(withSteps.userMessage.includes("1. Deposit"), "explain lists walkthrough steps");

  const pack = await getIntegrationPack(fake, SESSION);
  assert(pack.nextStep.includes("Do not invent an address"), "pack before deploy does not invent an address");
}

async function testHttpClient(): Promise<void> {
  const down = await createHttpClient({
    baseUrl: "http://127.0.0.1:9",
    apiKey: "cp_smoke_not_a_real_key",
  }).listChains();
  assert(
    down.userMessage.includes("isn’t reachable at http://127.0.0.1:9"),
    "the HTTP client reports a closed port in plain language",
    down.userMessage,
  );

  const server = createServer((request, response) => {
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify(rejectedApiKey()));
    request.resume();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") fail("test auth server did not bind");
  try {
    const rejected = await createHttpClient({
      baseUrl: `http://127.0.0.1:${address.port}`,
      apiKey: "cp_smoke_not_a_real_key",
    }).listChains();
    assert(rejected.userMessage.includes("API key was rejected"), "the HTTP client surfaces a 401");
    assert(rejected.nextStep.includes("Do not guess a key"), "the HTTP client keeps the 401 next step");
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function testProtocol(fake: FakeClient): Promise<void> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createChainpilotServer(fake);
  await server.connect(serverTransport);
  const client = new Client({ name: "chainpilot-smoke", version: "0.0.1" });
  await client.connect(clientTransport);
  try {
    const listed = await client.listTools();
    const names = listed.tools.map((tool) => tool.name).sort();
    assert(
      names.includes("generate_contract") &&
        names.includes("confirm_and_deploy") &&
        names.includes("prepare_deployment") &&
        names.includes("explain_contract"),
      "stdio server registers the contract tools",
      names,
    );
    const result = (await client.callTool({
      name: "generate_contract",
      arguments: { message: "Create a vault on Fuji" },
    })) as { content?: Array<{ type: string; text?: string }> };
    const text = result.content?.find((item) => item.type === "text");
    const body = text?.text ?? "";
    assert(body.includes("Which network"), "a tool call returns the user-facing question", body);
    assert(body.includes("Assistant next step:"), "a tool call includes the next step");
  } finally {
    await client.close();
    await server.close();
  }
}

function testStdioLauncher(): Promise<void> {
  const launcher = join(dirname(fileURLToPath(import.meta.url)), "..", "bin", "chainpilot-mcp.mjs");
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [launcher], {
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        CHAINPILOT_API_KEY: "cp_smoke_not_a_real_key",
        CHAINPILOT_BASE_URL: "http://127.0.0.1:9",
      },
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`stdio launcher timed out.\nstderr:\n${stderr}`));
    }, 15_000);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
      if (!stdout.includes("chainpilot") && !stdout.includes("protocolVersion")) return;
      clearTimeout(timer);
      child.kill("SIGTERM");
      if (stdout.includes("cp_smoke_not_a_real_key")) {
        reject(new Error("stdio launcher leaked the API key on stdout"));
        return;
      }
      ok("stdio launcher answers initialize");
      resolve();
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "chainpilot-smoke", version: "0.0.1" },
        },
      })}\n`,
    );
  });
}

async function main(): Promise<void> {
  console.log("ChainPilot MCP smoke test");
  const fake = new FakeClient();
  await testHappyPath(fake);
  await testFailures(fake);
  await testExplain(fake);
  await testHttpClient();
  await testProtocol(fake);
  await testStdioLauncher();
  console.log("\nAll MCP smoke checks passed.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
