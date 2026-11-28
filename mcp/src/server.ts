/**
 * AvaCore MCP tools. Stdio and HTTP both use this server.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { AvacoreClient } from "./client.js";
import { toolResult } from "./messages.js";
import {
  compileContract,
  confirmAndDeploy,
  explainContract,
  generateContract,
  getDeploymentStatus,
  getIntegrationPack,
  listSupportedChains,
  prepareDeployment,
} from "./tools.js";

export const SERVER_INSTRUCTIONS = [
  "You are AvaCore. Take the user from a plain-language idea to an on-chain deploy with minimum work.",
  "Preferred flow: generate_contract → compile_contract → show a short summary → ask them to reply yes in this chat → confirm_and_deploy → they open the approvalUrl and sign with their linked wallet → get_deployment_status → get_integration_pack.",
  "Deploys always use the customer’s linked wallet (they pay gas). Never use or ask for a server private key.",
  "If confirm_and_deploy returns a connectUrl, tell them to open Settings → Wallet in AvaCore and connect once, then retry.",
  "When confirm_and_deploy returns approvalUrl, show that link and tell them to confirm in their wallet. Then call get_deployment_status.",
  "Never ask for a private key, seed phrase, or secret key.",
  "Only call confirm_and_deploy with confirmed=true after the user clearly agrees (e.g. “yes”, “deploy”, “I agree”).",
  "For Avalanche C-Chain / mainnet, also require an explicit mainnet-risk acknowledgement and pass confirmMainnet=true.",
  "When status is needs_input, ask the question, then call generate_contract again with the same sessionId.",
  "Do not call confirm_and_deploy or prepare_deployment until compile_contract has succeeded.",
  "If compile fails, regenerate only when nextStep says so, and only once.",
  "If the chain is unsupported, offer the listed networks and wait for a choice.",
].join(" ");

const sessionId = z
  .string()
  .optional()
  .describe("Draft id from an earlier generate_contract call. Omit it on the first request.");

export function createAvacoreServer(client: AvacoreClient): McpServer {
  const server = new McpServer(
    { name: "avacore", version: "0.1.0" },
    { instructions: SERVER_INSTRUCTIONS },
  );

  server.registerTool(
    "list_supported_chains",
    {
      title: "List supported chains",
      description:
        "List the networks AvaCore can deploy to, including which are testnets and which spend real funds. Call this when the user asks which chains are available or names a network you are unsure about.",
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
        "Same wallet deploy link as confirm_and_deploy. Prefer confirm_and_deploy after the user agrees in chat. Requires the customer’s wallet to be linked in AvaCore Settings. Never ask them to paste a key.",
      inputSchema: { sessionId: z.string().describe("Draft id from generate_contract.") },
    },
    async (args) => toolResult(await prepareDeployment(client, args.sessionId)),
  );

  server.registerTool(
    "confirm_and_deploy",
    {
      title: "Confirm and deploy",
      description:
        "After the user agrees in chat, create a deploy link for their linked AvaCore wallet (they sign and pay gas). Set confirmed=true only when they clearly say yes/deploy/I agree. For Avalanche C-Chain also set confirmMainnet=true after they acknowledge real-funds risk. If no wallet is linked, returns a Settings connectUrl. Show approvalUrl when returned, then poll get_deployment_status.",
      inputSchema: {
        sessionId: z.string().describe("Draft id from generate_contract."),
        confirmed: z
          .boolean()
          .describe("True only after the user clearly agrees to deploy in this chat."),
        confirmMainnet: z
          .boolean()
          .optional()
          .describe("Required true for Avalanche C-Chain after they acknowledge mainnet risk."),
        constructorArgs: z
          .array(z.string())
          .optional()
          .describe("Constructor argument strings in ABI order when known; otherwise they can fill them on the deploy page."),
      },
    },
    async (args) => toolResult(await confirmAndDeploy(client, args)),
  );

  server.registerTool(
    "get_deployment_status",
    {
      title: "Get deployment status",
      description:
        "Read the draft status: still collecting details, compiled, awaiting confirmation, or deployed. Use after confirm_and_deploy or if the user asks for status.",
      inputSchema: { sessionId: z.string().describe("Draft id from generate_contract.") },
    },
    async (args) => toolResult(await getDeploymentStatus(client, args.sessionId)),
  );

  server.registerTool(
    "get_integration_pack",
    {
      title: "Get the integration pack",
      description:
        "Return the integration files (deployment.json, viem helpers, env vars, and a wire-it prompt) after the contract is deployed. If not deployed yet, asks them to confirm in chat or returns an optional approval link.",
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
