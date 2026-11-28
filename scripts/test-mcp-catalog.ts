/**
 * Lock the Phase 5 message catalog.
 * Exact userMessage / nextStep pairs the MCP and Settings UI depend on.
 *
 * Usage: npm run test:mcp-catalog
 */

import {
  appUnreachable,
  approvalConflict,
  compileFailedRetryLeft,
  compileFailedRetryUsed,
  emptyRequest,
  expiredLink,
  keyCreated,
  needsDetail,
  packBeforeDeploy,
  prepareBeforeCompile,
  rejectedApiKey,
  turnAlreadyRunning,
  unexpected,
  unsupportedChain,
  waitingForSignature,
} from "@/lib/mcp/messages";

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

function assertPair(
  label: string,
  body: { userMessage: string; nextStep: string; status: string },
  expected: { userMessage: string; nextStep: string; status: string },
): void {
  if (body.status !== expected.status) {
    fail(`${label} status`, { got: body.status, expected: expected.status });
  }
  if (body.userMessage !== expected.userMessage) {
    fail(`${label} userMessage`, {
      got: body.userMessage,
      expected: expected.userMessage,
    });
  }
  if (body.nextStep !== expected.nextStep) {
    fail(`${label} nextStep`, {
      got: body.nextStep,
      expected: expected.nextStep,
    });
  }
  ok(label);
}

const SESSION = "11111111-1111-4111-8111-111111111111";
const URL = "http://localhost:3000/deploy?prep=token";

assertPair("app unreachable", appUnreachable("http://127.0.0.1:9"), {
  status: "failed",
  userMessage:
    "ChainPilot isn’t reachable at http://127.0.0.1:9. Start it with npm run dev, then try this again.",
  nextStep: "Retry the same tool call after the app is up.",
});

assertPair("rejected API key", rejectedApiKey(), {
  status: "failed",
  userMessage:
    "This API key was rejected. Generate a new one in Settings, on the MCP tab, and update the Cursor config.",
  nextStep: "Stop. Do not guess a key.",
});

assertPair("empty request", emptyRequest(), {
  status: "needs_input",
  userMessage:
    "Tell me what the contract should do, and which network to use. Fuji is the usual testnet.",
  nextStep: "Call generate_contract with their answer.",
});

assertPair(
  "needs a detail",
  needsDetail(SESSION, "Which network should this vault use?"),
  {
    status: "needs_input",
    userMessage: "Which network should this vault use?",
    nextStep:
      "Ask that question, then call generate_contract again with the same sessionId.",
  },
);

assertPair("unsupported chain", unsupportedChain(SESSION), {
  status: "needs_input",
  userMessage:
    "ChainPilot can’t deploy there. Choose one: Avalanche Fuji (43113, testnet), Ethereum Sepolia (11155111, testnet), Base Sepolia (84532, testnet), or Avalanche C-Chain (43114, mainnet, real AVAX).",
  nextStep:
    "Ask them to pick one and call generate_contract with the same sessionId.",
});

assertPair(
  "compile failed, retry left",
  compileFailedRetryLeft(SESSION, "ParserError: missing semicolon."),
  {
    status: "failed",
    userMessage:
      "The contract did not compile. ParserError: missing semicolon. I can regenerate it once with that error attached.",
    nextStep:
      "Call generate_contract once with the same sessionId and retryCompile: true.",
  },
);

assertPair(
  "compile failed, retry used",
  compileFailedRetryUsed(SESSION, "ParserError: missing semicolon."),
  {
    status: "failed",
    userMessage:
      "It still doesn’t compile. ParserError: missing semicolon. Tell me what to change and I’ll start a new draft. I won’t retry the same error again.",
    nextStep: "Wait for the user. Do not call generate with retryCompile.",
  },
);

assertPair("prepare before compile", prepareBeforeCompile(SESSION), {
  status: "needs_input",
  userMessage:
    "The contract isn’t compiled yet, so I can’t deploy or mint an approval link.",
  nextStep: "Call compile_contract with this sessionId.",
});

assertPair("turn already running", turnAlreadyRunning(SESSION), {
  status: "failed",
  userMessage:
    "I’m still working on the previous reply for this session. Wait a moment and try again.",
  nextStep: "Retry generate_contract once with the same sessionId.",
});

assertPair("expired link, can prepare", expiredLink(SESSION, true), {
  status: "expired",
  userMessage:
    "This approval link is no longer valid. Ask for a new one and I’ll prepare a fresh link.",
  nextStep: "Call prepare_deployment with this sessionId.",
});

assertPair("expired link, cannot prepare", expiredLink(SESSION, false), {
  status: "expired",
  userMessage:
    "This approval link is no longer valid. Ask for a new one and I’ll prepare a fresh link.",
  nextStep: "The session is not compiled, so say so and wait for the user.",
});

assertPair("waiting for signature", waitingForSignature(SESSION, URL), {
  status: "ok",
  userMessage: `Optional browser approval link: ${URL}. Prefer asking the user to reply “yes, deploy” in Cursor, then call confirm_and_deploy. Do not ask them to paste a private key.`,
  nextStep:
    "If they agree in chat, call confirm_and_deploy with confirmed=true. Only tell them to open the link if they ask for the wallet UI.",
});

assertPair("pack before deploy with link", packBeforeDeploy(SESSION, URL), {
  status: "ok",
  userMessage: `Optional browser approval link: ${URL}. Prefer asking the user to reply “yes, deploy” in Cursor, then call confirm_and_deploy. Do not ask them to paste a private key.`,
  nextStep:
    "Do not invent an address. Prefer confirm_and_deploy after they agree in chat, then get_deployment_status.",
});

assertPair("approval conflict", approvalConflict(SESSION), {
  status: "failed",
  userMessage:
    "This approval was already used for a different deployment. I won’t overwrite it.",
  nextStep: "Call get_deployment_status.",
});

assertPair("unexpected", unexpected(), {
  status: "failed",
  userMessage:
    "Something went wrong on the ChainPilot server. Nothing was deployed. Try the same step again.",
  nextStep: "Retry once. If it fails again, stop and tell the user.",
});

const minted = keyCreated("cp_Ab12Cd");
assertPair("key created once", minted, {
  status: "ok",
  userMessage:
    "Copy this API key now. You will not be able to see it again. It starts with cp_Ab12Cd.",
  nextStep:
    "Put the key in the Cursor MCP config as CHAINPILOT_API_KEY. Do not paste it into the chat.",
});

console.log("\nAll MCP catalog assertions passed.");
