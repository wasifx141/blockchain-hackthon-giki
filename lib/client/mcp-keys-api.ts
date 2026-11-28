/**
 * Browser helpers for Settings → MCP.
 * The plaintext key lives only in React state for the one-time copy panel.
 */

export type McpKeySummary = {
  id: string;
  label: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export type MintedMcpKey = McpKeySummary & {
  apiKey: string;
};

type Envelope = {
  ok?: unknown;
  status?: unknown;
  userMessage?: unknown;
  data?: unknown;
};

function messageFrom(body: Envelope, fallback: string): string {
  return typeof body.userMessage === "string" && body.userMessage.trim()
    ? body.userMessage.trim()
    : fallback;
}

async function readEnvelope(response: Response): Promise<Envelope> {
  try {
    const body = (await response.json()) as unknown;
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Envelope;
    }
  } catch {
    // fall through
  }
  return {};
}

function parseKeyRow(value: unknown): McpKeySummary | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.label !== "string" ||
    typeof row.keyPrefix !== "string" ||
    typeof row.createdAt !== "string"
  ) {
    return null;
  }
  return {
    id: row.id,
    label: row.label,
    keyPrefix: row.keyPrefix,
    createdAt: row.createdAt,
    lastUsedAt: typeof row.lastUsedAt === "string" ? row.lastUsedAt : null,
  };
}

export async function fetchMcpKeys(): Promise<
  { ok: true; keys: McpKeySummary[] } | { ok: false; message: string }
> {
  try {
    const response = await fetch("/api/mcp/keys", {
      cache: "no-store",
      credentials: "same-origin",
    });
    const body = await readEnvelope(response);
    if (!response.ok || body.ok !== true) {
      return {
        ok: false,
        message: messageFrom(body, "Could not load MCP keys."),
      };
    }
    const data = body.data;
    const keysRaw =
      data && typeof data === "object" && !Array.isArray(data)
        ? (data as { keys?: unknown }).keys
        : null;
    const keys = Array.isArray(keysRaw)
      ? keysRaw.map(parseKeyRow).filter((row): row is McpKeySummary => row != null)
      : [];
    return { ok: true, keys };
  } catch {
    return {
      ok: false,
      message: "Could not reach AvaCore to load MCP keys.",
    };
  }
}

export async function mintMcpKey(label = "Cursor"): Promise<
  { ok: true; key: MintedMcpKey; userMessage: string } | { ok: false; message: string }
> {
  try {
    const response = await fetch("/api/mcp/keys", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label }),
      credentials: "same-origin",
    });
    const body = await readEnvelope(response);
    if (!response.ok || body.ok !== true) {
      return {
        ok: false,
        message: messageFrom(
          body,
          response.status === 403
            ? "New API keys are turned off on this server."
            : "Could not create an MCP API key.",
        ),
      };
    }
    const data = body.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, message: "The server did not return an API key." };
    }
    const row = data as Record<string, unknown>;
    const summary = parseKeyRow({
      id: row.id,
      label: row.label,
      keyPrefix: row.keyPrefix,
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
    });
    const apiKey = typeof row.apiKey === "string" ? row.apiKey.trim() : "";
    if (!summary || !apiKey.startsWith("ac_")) {
      return { ok: false, message: "The server did not return an API key." };
    }
    return {
      ok: true,
      key: { ...summary, apiKey },
      userMessage: messageFrom(
        body,
        `Copy this API key now. You will not be able to see it again. It starts with ${summary.keyPrefix}.`,
      ),
    };
  } catch {
    return {
      ok: false,
      message: "Could not reach AvaCore to create an API key.",
    };
  }
}

export async function revokeMcpKey(
  id: string,
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  try {
    const response = await fetch(`/api/mcp/keys/${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    const body = await readEnvelope(response);
    if (!response.ok || body.ok !== true) {
      return {
        ok: false,
        message: messageFrom(body, "Could not revoke that API key."),
      };
    }
    return {
      ok: true,
      message: messageFrom(
        body,
        "This API key is revoked. It can no longer call AvaCore.",
      ),
    };
  } catch {
    return {
      ok: false,
      message: "Could not reach AvaCore to revoke that API key.",
    };
  }
}
