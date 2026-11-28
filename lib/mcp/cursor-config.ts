/**
 * Cursor MCP config helpers. Safe for client and docs — never invent a key.
 */

export const MCP_LAUNCHER_PATH_PLACEHOLDER =
  "/absolute/path/to/blockchain-hackthon-giki/mcp/bin/avacore-mcp.mjs";

export const MCP_API_KEY_PLACEHOLDER = "ac_...";

export type CursorMcpConfigInput = {
  apiKey: string;
  baseUrl?: string;
  publicUrl?: string;
  launcherPath?: string;
};

export type RemoteCursorMcpConfigInput = {
  apiKey: string;
  /** Public site origin, e.g. https://your-app.vercel.app (no trailing slash). */
  publicUrl: string;
};

/** Strip trailing slashes from a public origin. */
export function normalizePublicUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/** Streamable HTTP MCP endpoint for a deployed AvaCore origin. */
export function mcpHttpEndpoint(publicUrl: string): string {
  return `${normalizePublicUrl(publicUrl)}/mcp`;
}

/**
 * Resolve the origin shown in Settings / docs.
 * Prefer AVACORE_PUBLIC_URL (or NEXT_PUBLIC_*), then the browser origin.
 */
export function resolveMcpPublicUrl(options?: {
  envUrl?: string | null;
  browserOrigin?: string | null;
  fallback?: string;
}): string {
  const fromEnv = options?.envUrl?.trim();
  if (fromEnv) return normalizePublicUrl(fromEnv);
  const fromBrowser = options?.browserOrigin?.trim();
  if (fromBrowser) return normalizePublicUrl(fromBrowser);
  return normalizePublicUrl(options?.fallback ?? "http://localhost:3000");
}

/** Remote Cursor config (Streamable HTTP) — preferred for the deployed app. */
export function buildRemoteCursorMcpConfigObject(
  input: RemoteCursorMcpConfigInput,
) {
  return {
    mcpServers: {
      avacore: {
        url: mcpHttpEndpoint(input.publicUrl),
        headers: {
          Authorization: `Bearer ${input.apiKey}`,
        },
      },
    },
  };
}

export function buildRemoteCursorMcpConfigJson(
  input: RemoteCursorMcpConfigInput,
): string {
  return `${JSON.stringify(buildRemoteCursorMcpConfigObject(input), null, 2)}\n`;
}

/** Local stdio Cursor config — for development only. */
export function buildLocalCursorMcpConfigObject(input: CursorMcpConfigInput) {
  const baseUrl = input.baseUrl?.trim() || "http://localhost:3000";
  const publicUrl = input.publicUrl?.trim() || baseUrl;
  const launcherPath =
    input.launcherPath?.trim() || MCP_LAUNCHER_PATH_PLACEHOLDER;
  return {
    mcpServers: {
      avacore: {
        command: "node",
        args: [launcherPath],
        env: {
          AVACORE_BASE_URL: baseUrl,
          AVACORE_API_KEY: input.apiKey,
          AVACORE_PUBLIC_URL: publicUrl,
        },
      },
    },
  };
}

export function buildLocalCursorMcpConfigJson(
  input: CursorMcpConfigInput,
): string {
  return `${JSON.stringify(buildLocalCursorMcpConfigObject(input), null, 2)}\n`;
}

/** @deprecated Prefer buildRemoteCursorMcpConfigObject for production. */
export function buildCursorMcpConfigObject(input: CursorMcpConfigInput) {
  return buildLocalCursorMcpConfigObject(input);
}

/** @deprecated Prefer buildRemoteCursorMcpConfigJson for production. */
export function buildCursorMcpConfigJson(input: CursorMcpConfigInput): string {
  return buildLocalCursorMcpConfigJson(input);
}

/** After the one-time reveal, the template keeps only the known prefix. */
export function maskedApiKey(prefix: string): string {
  const trimmed = prefix.trim();
  if (!trimmed) return MCP_API_KEY_PLACEHOLDER;
  return `${trimmed}…`;
}
