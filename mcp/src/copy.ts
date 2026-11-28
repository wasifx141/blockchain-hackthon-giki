/**
 * Messages the MCP process owns when it cannot reach ChainPilot.
 * The app owns the rest and returns them on the envelope.
 */

import type { McpEnvelope } from "./types.js";

export function unreachable(url: string): McpEnvelope {
  return {
    ok: false,
    status: "failed",
    userMessage: `ChainPilot isn’t reachable at ${url}. Start it with npm run dev, then try this again.`,
    nextStep: "Retry the same tool call after the app is up.",
  };
}

export function rejectedApiKey(): McpEnvelope {
  return {
    ok: false,
    status: "failed",
    userMessage:
      "This API key was rejected. Generate a new one in Settings, on the MCP tab, and update the Cursor config.",
    nextStep: "Stop. Do not guess a key.",
  };
}

export function missingApiKey(): McpEnvelope {
  return {
    ok: false,
    status: "failed",
    userMessage:
      "CHAINPILOT_API_KEY is not set. Generate a key in ChainPilot Settings, on the MCP tab, and put it in the Cursor MCP config.",
    nextStep: "Stop. Do not guess a key.",
  };
}

export function unexpected(): McpEnvelope {
  return {
    ok: false,
    status: "failed",
    userMessage:
      "Something went wrong on the ChainPilot server. Nothing was deployed. Try the same step again.",
    nextStep: "Retry once. If it fails again, stop and tell the user.",
  };
}

export function emptyRequest(): McpEnvelope {
  return {
    ok: false,
    status: "needs_input",
    userMessage:
      "Tell me what the contract should do, and which network to use. Fuji is the usual testnet.",
    nextStep: "Call generate_contract with their answer.",
  };
}
