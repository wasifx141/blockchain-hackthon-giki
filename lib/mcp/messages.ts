/**
 * Plain-language copy for MCP tools and the approval API.
 * Keep each case specific. Callers add sessionId and data.
 */

import { getSupportedChains } from "@/lib/chains";
import type { McpEnvelope, McpToolStatus } from "@/lib/mcp/types";

export function envelope(input: {
  status: McpToolStatus;
  userMessage: string;
  nextStep: string;
  sessionId?: string;
  data?: Record<string, unknown>;
}): McpEnvelope {
  const body: McpEnvelope = {
    ok: input.status === "ok",
    status: input.status,
    userMessage: input.userMessage,
    nextStep: input.nextStep,
  };
  if (input.sessionId) {
    body.sessionId = input.sessionId;
  }
  if (input.data && Object.keys(input.data).length > 0) {
    body.data = input.data;
  }
  return body;
}

export function supportedChainChoices(): Array<{
  id: number;
  name: string;
  isTestnet: boolean;
  warning: string | null;
}> {
  return getSupportedChains().map((chain) => ({
    id: chain.id,
    name: chain.name,
    isTestnet: chain.isTestnet,
    warning: chain.warning,
  }));
}

export function appUnreachable(url: string): McpEnvelope {
  return envelope({
    status: "failed",
    userMessage: `AvaCore isn’t reachable at ${url}. Start it with npm run dev, then try this again.`,
    nextStep: "Retry the same tool call after the app is up.",
  });
}

export function rejectedApiKey(): McpEnvelope {
  return envelope({
    status: "failed",
    userMessage:
      "This API key was rejected. Generate a new one in Settings, on the MCP tab, and update the Cursor config.",
    nextStep: "Stop. Do not guess a key.",
  });
}

export function keyCreationDisabled(): McpEnvelope {
  return envelope({
    status: "failed",
    userMessage:
      "New API keys are turned off on this server. Ask the person running AvaCore to set MCP_KEY_CREATION=enabled.",
    nextStep: "Stop. Do not invent a key.",
  });
}

export function keyCreated(prefix: string): McpEnvelope {
  return envelope({
    status: "ok",
    userMessage: `Copy this API key now. You will not be able to see it again. It starts with ${prefix}.`,
    nextStep:
      "Put the key in the Cursor MCP config as AVACORE_API_KEY. Do not paste it into the chat.",
  });
}

export function keyRevoked(): McpEnvelope {
  return envelope({
    status: "ok",
    userMessage: "This API key is revoked. It can no longer call AvaCore.",
    nextStep:
      "Generate a new key in Settings, on the MCP tab, and update the Cursor config.",
  });
}

export function emptyRequest(sessionId?: string): McpEnvelope {
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage:
      "Tell me what the contract should do, and which network to use. Fuji is the usual testnet.",
    nextStep: "Call generate_contract with their answer.",
    data: { supportedChains: supportedChainChoices() },
  });
}

export function needsDetail(sessionId: string, question: string): McpEnvelope {
  const userMessage = question.trim() || "I need one more detail before I write this contract.";
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage,
    nextStep:
      "Ask that question, then call generate_contract again with the same sessionId.",
    data: { supportedChains: supportedChainChoices() },
  });
}

export function unsupportedChain(sessionId?: string): McpEnvelope {
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage:
      "AvaCore can’t deploy there. Choose one: Avalanche Fuji (43113, testnet), Ethereum Sepolia (11155111, testnet), Base Sepolia (84532, testnet), or Avalanche C-Chain (43114, mainnet, real AVAX).",
    nextStep:
      "Ask them to pick one and call generate_contract with the same sessionId.",
    data: { supportedChains: supportedChainChoices() },
  });
}

export function readyToCompile(input: {
  sessionId: string;
  modelMessage: string;
  hasSimulation: boolean;
  data: Record<string, unknown>;
}): McpEnvelope {
  const base =
    input.modelMessage.trim() || "The contract is ready to compile.";
  const userMessage = input.hasSimulation
    ? base
    : `${base} A step-by-step walkthrough was not included with this draft. You can still compile and approve it.`;
  return envelope({
    status: "ok",
    sessionId: input.sessionId,
    userMessage,
    nextStep: "Call compile_contract with this sessionId.",
    data: input.data,
  });
}

export function compileFailedRetryLeft(
  sessionId: string,
  firstLine: string,
): McpEnvelope {
  return envelope({
    status: "failed",
    sessionId,
    userMessage: `The contract did not compile. ${firstLine} I can regenerate it once with that error attached.`,
    nextStep:
      "Call generate_contract once with the same sessionId and retryCompile: true.",
  });
}

export function compileFailedRetryUsed(
  sessionId: string,
  firstLine: string,
): McpEnvelope {
  return envelope({
    status: "failed",
    sessionId,
    userMessage: `It still doesn’t compile. ${firstLine} Tell me what to change and I’ll start a new draft. I won’t retry the same error again.`,
    nextStep: "Wait for the user. Do not call generate with retryCompile.",
  });
}

export function prepareBeforeCompile(sessionId: string): McpEnvelope {
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage: "The contract isn’t compiled yet, so I can’t deploy or mint an approval link.",
    nextStep: "Call compile_contract with this sessionId.",
  });
}

export function nothingToCompile(sessionId: string): McpEnvelope {
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage:
      "There’s no contract to compile yet. Describe what you want, and I’ll generate it first.",
    nextStep:
      "Call generate_contract with this sessionId and the user’s description.",
  });
}

export function turnAlreadyRunning(sessionId: string): McpEnvelope {
  return envelope({
    status: "failed",
    sessionId,
    userMessage:
      "I’m still working on the previous reply for this session. Wait a moment and try again.",
    nextStep: "Retry generate_contract once with the same sessionId.",
  });
}

export function expiredLink(sessionId?: string, canPrepare = false): McpEnvelope {
  return envelope({
    status: "expired",
    sessionId,
    userMessage:
      "This approval link is no longer valid. Ask for a new one and I’ll prepare a fresh link.",
    nextStep: canPrepare
      ? "Call prepare_deployment with this sessionId."
      : "The session is not compiled, so say so and wait for the user.",
  });
}

export function waitingForSignature(
  sessionId: string,
  url: string,
  linkedWallet?: string,
): McpEnvelope {
  const walletBit = linkedWallet
    ? ` Sign with your linked wallet ${linkedWallet} — you pay gas from that account.`
    : " Connect the wallet linked to your AvaCore account and confirm — you pay gas.";
  return envelope({
    status: "ok",
    sessionId,
    userMessage: `Open this deploy link and confirm in your wallet: ${url}.${walletBit} Never paste a private key.`,
    nextStep:
      "Show the approvalUrl to the user. After they confirm in the browser, call get_deployment_status. Do not ask for a private key.",
    data: {
      approvalUrl: url,
      ...(linkedWallet ? { linkedWalletAddress: linkedWallet } : {}),
    },
  });
}

export function packBeforeDeploy(sessionId: string, url?: string): McpEnvelope {
  if (url) {
    const waiting = waitingForSignature(sessionId, url);
    return {
      ...waiting,
      nextStep:
        "Do not invent an address. Show the approvalUrl, then call get_deployment_status after they sign.",
    };
  }
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage:
      "Nothing is deployed yet. Compile the contract, ask the user to confirm in chat, then call confirm_and_deploy.",
    nextStep:
      "Call compile_contract, then after they agree call confirm_and_deploy with confirmed=true.",
  });
}

export function confirmDeployNeedsAgreement(sessionId: string): McpEnvelope {
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage:
      "I won’t deploy until you explicitly agree. Reply something like “yes, deploy” and I’ll send a link so your linked wallet can sign.",
    nextStep:
      "Show the summary again. When the user clearly agrees, call confirm_and_deploy with confirmed=true.",
  });
}

export function confirmDeployNeedsMainnetAck(sessionId: string, chainName: string): McpEnvelope {
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage: `${chainName} spends real funds from your wallet. Reply that you understand the mainnet risk and want to deploy, then I’ll continue.`,
    nextStep:
      "When they acknowledge mainnet risk, call confirm_and_deploy with confirmed=true and confirmMainnet=true.",
  });
}

export function confirmDeployNeedsWallet(
  sessionId: string,
  connectUrl: string,
): McpEnvelope {
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage: `Connect your wallet once in AvaCore before Cursor can deploy with your account: ${connectUrl}. After it’s linked, say “yes, deploy” again.`,
    nextStep:
      "Show the connectUrl. When they say the wallet is linked, call confirm_and_deploy again with confirmed=true.",
    data: { connectUrl },
  });
}

/** @deprecated Server-key deploy removed; kept so old call sites compile until cleaned up. */
export function confirmDeployMissingKey(sessionId: string): McpEnvelope {
  return confirmDeployNeedsWallet(
    sessionId,
    "open Settings → Wallet in AvaCore",
  );
}

export function approvalConflict(sessionId: string): McpEnvelope {
  return envelope({
    status: "failed",
    sessionId,
    userMessage:
      "This approval was already used for a different deployment. I won’t overwrite it.",
    nextStep: "Call get_deployment_status.",
  });
}

export function unexpected(): McpEnvelope {
  return envelope({
    status: "failed",
    userMessage:
      "Something went wrong on the AvaCore server. Nothing was deployed. Try the same step again.",
    nextStep: "Retry once. If it fails again, stop and tell the user.",
  });
}

export function invalidBody(detail: string): McpEnvelope {
  return envelope({
    status: "failed",
    userMessage: `That request wasn’t valid. ${detail}`,
    nextStep: "Fix the request and try the same step again.",
  });
}

export function sessionNotFound(): McpEnvelope {
  return envelope({
    status: "failed",
    userMessage:
      "I don’t have a draft with that session. Start again by describing the contract.",
    nextStep: "Call generate_contract without a sessionId.",
  });
}

export function databaseUnavailable(): McpEnvelope {
  return envelope({
    status: "failed",
    userMessage:
      "AvaCore can’t reach its database, so this draft wasn’t saved. Check DATABASE_URL and try again.",
    nextStep: "Retry the same step after the database is reachable.",
  });
}

export function alreadyDeployedSession(sessionId: string): McpEnvelope {
  return envelope({
    status: "ok",
    sessionId,
    userMessage:
      "This session is already deployed. I won’t compile or replace it. Describe a new contract if you want another draft.",
    nextStep:
      "Call get_deployment_status with this sessionId, or generate_contract without a sessionId to start over.",
  });
}

export function deploymentMissing(sessionId?: string): McpEnvelope {
  return envelope({
    status: "failed",
    sessionId,
    userMessage:
      "I couldn’t find that deployment, so I didn’t mark this session as deployed.",
    nextStep: "Confirm the deployment id and try the complete call again.",
  });
}

export function noStoredCompileError(sessionId: string): McpEnvelope {
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage:
      "There’s no compile error stored on this session, so I can’t regenerate from one.",
    nextStep:
      "Call compile_contract, or call generate_contract with a normal message and no retryCompile.",
  });
}

export function newDraftAfterDeploy(sessionId: string, modelMessage: string): McpEnvelope {
  return envelope({
    status: "needs_input",
    sessionId,
    userMessage: `The previous session is already deployed, so this is a new draft. ${modelMessage.trim()}`,
    nextStep:
      "Ask that question, then call generate_contract again with this new sessionId.",
    data: { supportedChains: supportedChainChoices() },
  });
}

/** First useful compiler line for the user-facing sentence. */
export function firstCompilerLine(input: {
  message: string;
  details?: string[];
}): string {
  const detail = input.details?.find((line) => line.trim().length > 0);
  const raw = (detail ?? input.message).split("\n")[0]?.trim() || "The compiler returned an error.";
  return raw.length > 240 ? `${raw.slice(0, 237)}…` : raw;
}

export function looksLikeChainRefusal(message: string): boolean {
  return /can(?:'t|not) target that network|not supported|unsupported or missing chainid|only supports:/i.test(
    message,
  );
}
