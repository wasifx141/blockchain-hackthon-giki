/**
 * Pure status decisions. Routes use these so a refresh or a double call
 * does not throw and does not move a deployed session backward.
 */

import type { McpPrepStatusName } from "@/lib/mcp/types";

const LIVE_APPROVAL: ReadonlySet<McpPrepStatusName> = new Set([
  "awaiting_approval",
  "opened",
]);

export type PrepareDecision =
  | { action: "reuse" }
  | { action: "mint" }
  | { action: "not_compiled" }
  | { action: "already_deployed" };

export function decidePrepare(input: {
  status: McpPrepStatusName;
  hasCompile: boolean;
  hasToken: boolean;
  expiresAt: Date | null;
  now: Date;
}): PrepareDecision {
  if (input.status === "deployed") {
    return { action: "already_deployed" };
  }
  const unexpired =
    input.hasToken &&
    input.expiresAt !== null &&
    input.expiresAt.getTime() > input.now.getTime();
  if (LIVE_APPROVAL.has(input.status) && unexpired) {
    return { action: "reuse" };
  }
  if (input.hasCompile) {
    return { action: "mint" };
  }
  return { action: "not_compiled" };
}

/** Status to persist after a successful compile. Never leaves an open approval. */
export function compileSuccessStatus(
  current: McpPrepStatusName,
): McpPrepStatusName {
  if (current === "deployed") return "deployed";
  if (current === "awaiting_approval" || current === "opened") return current;
  return "compiled";
}

export type PrepReadDecision = "expired" | "mark_opened" | "noop";

export function decidePrepRead(input: {
  status: McpPrepStatusName;
  expiresAt: Date | null;
  now: Date;
}): PrepReadDecision {
  if (input.status === "deployed") return "noop";
  if (
    input.expiresAt !== null &&
    input.expiresAt.getTime() <= input.now.getTime()
  ) {
    return "expired";
  }
  if (input.status === "awaiting_approval") return "mark_opened";
  return "noop";
}

export type CompleteDecision =
  | "expired"
  | "missing_deployment"
  | "idempotent"
  | "conflict"
  | "link";

export function decideComplete(input: {
  status: McpPrepStatusName;
  expiresAt: Date | null;
  now: Date;
  linkedDeploymentId: string | null;
  requestedDeploymentId: string;
  deploymentExists: boolean;
}): CompleteDecision {
  if (
    input.linkedDeploymentId &&
    input.linkedDeploymentId === input.requestedDeploymentId
  ) {
    return "idempotent";
  }
  if (
    input.linkedDeploymentId &&
    input.linkedDeploymentId !== input.requestedDeploymentId
  ) {
    return "conflict";
  }
  if (!input.deploymentExists) return "missing_deployment";
  if (input.status === "deployed") return "link";
  if (
    input.expiresAt !== null &&
    input.expiresAt.getTime() <= input.now.getTime()
  ) {
    return "expired";
  }
  return "link";
}

export function tokenIsReusable(input: {
  status: McpPrepStatusName;
  hasToken: boolean;
  expiresAt: Date | null;
  now: Date;
}): boolean {
  return decidePrepare({ ...input, hasCompile: true }).action === "reuse";
}
