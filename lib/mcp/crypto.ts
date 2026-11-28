/**
 * API keys are stored as SHA-256 hashes.
 * Approval tokens are hashed for lookup and also stored so a repeated
 * prepare can reprint the same unexpired link.
 */

import { createHash, randomBytes } from "node:crypto";

export const APPROVAL_TTL_MS = 2 * 60 * 60 * 1000;
export const TURN_LOCK_MS = 2 * 60 * 1000;

export function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function generateApiKey(): {
  plaintext: string;
  prefix: string;
  hash: string;
} {
  const plaintext = `ac_${randomBytes(24).toString("base64url")}`;
  return {
    plaintext,
    prefix: plaintext.slice(0, 9),
    hash: hashSecret(plaintext),
  };
}

export function generateApprovalToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashSecret(token) };
}

export function avacorePublicUrl(): string {
  const raw = process.env.AVACORE_PUBLIC_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export function approvalUrlForToken(token: string): string {
  return `${avacorePublicUrl()}/deploy?prep=${encodeURIComponent(token)}`;
}

/** First-time MCP setup: customer links a wallet on Settings → Wallet. */
export function walletConnectSettingsUrl(): string {
  return `${avacorePublicUrl()}/settings?tab=wallet`;
}

/** Default enabled. Set MCP_KEY_CREATION=disabled to stop minting. */
export function mcpKeyCreationEnabled(): boolean {
  const raw = process.env.MCP_KEY_CREATION?.trim().toLowerCase();
  if (!raw) return true;
  return raw === "enabled" || raw === "true" || raw === "1";
}
