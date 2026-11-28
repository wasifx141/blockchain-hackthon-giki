/**
 * Envelope returned by every ChainPilot MCP route and tool.
 * The host model should show userMessage and follow nextStep.
 */

export type McpToolStatus = "ok" | "needs_input" | "failed" | "expired";

export type McpEnvelope = {
  ok: boolean;
  status: McpToolStatus;
  userMessage: string;
  nextStep: string;
  sessionId?: string;
  data?: Record<string, unknown>;
};

export function isMcpEnvelope(value: unknown): value is McpEnvelope {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  const status = row.status;
  return (
    typeof row.userMessage === "string" &&
    typeof row.nextStep === "string" &&
    (status === "ok" ||
      status === "needs_input" ||
      status === "failed" ||
      status === "expired")
  );
}
