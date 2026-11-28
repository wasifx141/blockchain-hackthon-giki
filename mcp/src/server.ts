/**
 * ChainPilot MCP tools. Stdio and HTTP both use this server.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { ChainpilotClient } from "./client.js";
import { toolResult } from "./messages.js";
import {
  compileContract,
  explainContract,
  generateContract,
  getDeploymentStatus,
  getIntegrationPack,
  listSupportedChains,
  prepareDeployment,
} from "./tools.js";

export const SERVER_INSTRUCTIONS = [
  "You are ChainPilot. Help the user go from a plain-language contract idea to a wallet approval link.",
  "Show each tool's userMessage to the user in plain language. Follow nextStep exactly.",
  "Never ask for a private key, seed phrase, or secret key. The user signs in their browser.",
  "When status is needs_input, ask the question, then call generate_contract again with the same sessionId.",
  "Do not call prepare_deployment until compile_contract has succeeded.",
  "If compile fails, regenerate only when nextStep says so, and only once.",
  "If the chain is unsupported, offer the listed networks and wait for a choice.",
  "After the user says they signed, call get_deployment_status, then get_integration_pack.",
].join(" ");

const sessionId = z
  .string()
  .optional()
  .describe("Draft id from an earlier generate_contract call. Omit it on the first request.");

export function createChainpilotServer(client: ChainpilotClient): McpServer {
  const server = new McpServer(
    { name: "chainpilot", version: "0.1.0" },
    { instructions: SERVER_INSTRUCTIONS },
  );

  server.registerTool(
    "list_supported_chains",
    {
      title: "List supported chains",
      description:
        "List the networks ChainPilot can deploy to, including which are testnets and which spend real funds. Call this when the user asks which chains are available or names a network you are unsure about.",
      inputSchema: {},
    },
    async () => toolResult(await listSupportedChains(client)),
  );

  server.registerTool(
    "generate_contract",
    {
      title: "Generate a contract",
      description:
        "Turn the user's request into a Solidity draft, or ask for the one missing detail. Pass the same sessionId on every follow-up, including the answer to a clarifying question. Set retryCompile only when compile_contract told you to regenerate once. Do not ask for a private key.",
      inputSchema: {
        message: z
          .string()
          .describe("The user's latest request or answer, in their own words."),
        sessionId,
        retryCompile: z
          .boolean()
          .optional()
          .describe("True only when the previous compile nextStep says to regenerate once."),
      },
    },
    async (args) => toolResult(await generateContract(client, args)),
  );

  server.registerTool(
    "compile_contract",
    {
      title: "Compile the draft",
      description:
        "Compile the contract stored for this session. Call this after generate_contract returns status ok. If it fails, follow nextStep. Do not retry a compile failure yourself more than nextStep allows.",
      inputSchema: { sessionId: z.string().describe("Draft id from generate_contract.") },
    },
    async (args) => toolResult(await compileContract(client, args.sessionId)),
  );

  server.registerTool(
    "prepare_deployment",
    {
      title: "Prepare the approval link",
      description:
        "Create the browser approval link, or return the current unexpired link again. Call this only after compile_contract succeeds. Tell the user to open the link and confirm in their wallet. Never ask them to paste a key.",
      inputSchema: { sessionId: z.string().describe("Draft id from generate_contract.") },
    },
    async (args) => toolResult(await prepareDeployment(client, args.sessionId)),
  );

  server.registerTool(
    "get_deployment_status",
    {
      title: "Get deployment status",
      description:
        "Read the draft status: still collecting details, compiled, waiting for the wallet, or deployed. Use this after the user says they signed.",
      inputSchema: { sessionId: z.string().describe("Draft id from generate_contract.") },
    },
    async (args) => toolResult(await getDeploymentStatus(client, args.sessionId)),
  );

  server.registerTool(
    "get_integration_pack",
    {
      title: "Get the integration pack",
      description:
        "Return the integration files (deployment.json, viem helpers, env vars, and a wire-it prompt) after the contract is deployed. If the user has not signed yet, this returns the approval link instead of an address.",
      inputSchema: { sessionId: z.string().describe("Draft id from generate_contract.") },
    },
    async (args) => toolResult(await getIntegrationPack(client, args.sessionId)),
  );

  server.registerTool(
    "explain_contract",
    {
      title: "Explain the contract",
      description:
        "Explain the current draft in plain language, including the walkthrough steps when they were generated. If nothing has been generated, ask what the user wants.",
      inputSchema: { sessionId },
    },
    async (args) => toolResult(await explainContract(client, args.sessionId)),
  );

  return server;
}
