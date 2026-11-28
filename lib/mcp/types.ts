/**
 * Public envelope for every MCP HTTP route.
 * Tools in the MCP process show `userMessage` and follow `nextStep`.
 */

export const MCP_PREP_STATUSES = [
  "drafting",
  "needs_input",
  "compiled",
  "awaiting_approval",
  "opened",
  "deployed",
  "expired",
  "failed",
] as const;

export type McpPrepStatusName = (typeof MCP_PREP_STATUSES)[number];

export type McpToolStatus = "ok" | "needs_input" | "failed" | "expired";

export type McpEnvelope = {
  ok: boolean;
  status: McpToolStatus;
  userMessage: string;
  nextStep: string;
  sessionId?: string;
  data?: Record<string, unknown>;
};

export type McpRouteResult = {
  httpStatus: number;
  body: McpEnvelope;
};
