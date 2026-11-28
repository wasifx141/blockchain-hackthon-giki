/**
 * Browser handoff for /deploy?prep=<token>.
 * The token is an approval link, not a wallet key.
 */

import type { DeployDraft } from "@/lib/client/deploy-draft";
import { expiredLink } from "@/lib/mcp/messages";
import { normalizeSimulationModel } from "@/lib/simulation/parse";

const EXPIRED_MESSAGE = expiredLink().userMessage;

export const PREP_STATUS_NOTE =
  "Deployment saved. Status in Cursor may take a refresh.";

export type PreparedDraft = Omit<DeployDraft, "updatedAt" | "constructorArgs"> & {
  expectedWalletAddress?: string;
};

export type PrepLoadResult =
  | {
      ok: true;
      draft: PreparedDraft;
      banner?: string;
      expectedWalletAddress?: string;
    }
  | { ok: false; message: string };

function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

/** Turn a prep route JSON body into a deploy draft, or the message to show. */
export function prepDraftFromPayload(body: unknown): PrepLoadResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, message: EXPIRED_MESSAGE };
  }
  const row = body as Record<string, unknown>;
  const userMessage = text(row.userMessage) ?? EXPIRED_MESSAGE;
  if (row.status !== "ok") {
    return { ok: false, message: userMessage };
  }
  const data = row.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, message: userMessage };
  }
  const fields = data as Record<string, unknown>;
  const contractSource =
    typeof fields.contractSource === "string" ? fields.contractSource : "";
  const contractName = text(fields.contractName) ?? "";
  const chainId = fields.chainId;
  if (
    !contractSource.trim() ||
    !contractName ||
    typeof chainId !== "number" ||
    !Number.isInteger(chainId)
  ) {
    return { ok: false, message: userMessage };
  }

  const simulation = normalizeSimulationModel(fields.simulation);
  const summary = text(fields.summary);
  const sessionId = text(fields.sessionId) ?? text(row.sessionId);
  const expectedWalletAddress = text(fields.expectedWalletAddress);
  const draft: PreparedDraft = {
    contractSource,
    contractName,
    chainId,
    ...(summary ? { summary } : {}),
    ...(simulation ? { simulation } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(expectedWalletAddress ? { expectedWalletAddress } : {}),
  };
  const banner =
    fields.sessionStatus === "deployed" ? userMessage : undefined;
  return {
    ok: true,
    draft,
    ...(banner ? { banner } : {}),
    ...(expectedWalletAddress ? { expectedWalletAddress } : {}),
  };
}

export async function loadPreparedDraft(token: string): Promise<PrepLoadResult> {
  try {
    const response = await fetch(
      `/api/mcp/prep/${encodeURIComponent(token)}`,
      { cache: "no-store" },
    );
    const body: unknown = await response.json();
    return prepDraftFromPayload(body);
  } catch {
    return {
      ok: false,
      message:
        "AvaCore couldn’t load this approval link. Ask Cursor for a fresh one.",
    };
  }
}

/** Tell the MCP session which deployment the wallet just saved. */
export async function markPrepDeployed(
  token: string,
  deploymentId: string,
): Promise<boolean> {
  try {
    const response = await fetch(
      `/api/mcp/prep/${encodeURIComponent(token)}/complete`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deploymentId }),
      },
    );
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !body || typeof body !== "object") return false;
    const row = body as { ok?: unknown; status?: unknown };
    return row.ok === true && row.status === "ok";
  } catch {
    return false;
  }
}
