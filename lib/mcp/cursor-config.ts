/**
 * Cursor MCP config helpers. Safe for client and docs — never invent a key.
 */

export const MCP_LAUNCHER_PATH_PLACEHOLDER =
  "/absolute/path/to/blockchain-hackthon-giki/mcp/bin/chainpilot-mcp.mjs";

export const MCP_API_KEY_PLACEHOLDER = "cp_...";

export type CursorMcpConfigInput = {
  apiKey: string;
  baseUrl?: string;
  publicUrl?: string;
  launcherPath?: string;
};

/** Build the Cursor mcpServers JSON object. */
export function buildCursorMcpConfigObject(input: CursorMcpConfigInput) {
  const baseUrl = input.baseUrl?.trim() || "http://localhost:3000";
  const publicUrl = input.publicUrl?.trim() || baseUrl;
  const launcherPath =
    input.launcherPath?.trim() || MCP_LAUNCHER_PATH_PLACEHOLDER;
  return {
    mcpServers: {
      chainpilot: {
        command: "node",
        args: [launcherPath],
        env: {
          CHAINPILOT_BASE_URL: baseUrl,
          CHAINPILOT_API_KEY: input.apiKey,
          CHAINPILOT_PUBLIC_URL: publicUrl,
        },
      },
    },
  };
}

export function buildCursorMcpConfigJson(input: CursorMcpConfigInput): string {
  return `${JSON.stringify(buildCursorMcpConfigObject(input), null, 2)}\n`;
}

/** After the one-time reveal, the template keeps only the known prefix. */
export function maskedApiKey(prefix: string): string {
  const trimmed = prefix.trim();
  if (!trimmed) return MCP_API_KEY_PLACEHOLDER;
  return `${trimmed}…`;
}
