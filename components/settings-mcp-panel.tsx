"use client";

/**
 * Settings → MCP: mint a key once, copy it, then show only the prefix.
 * The plaintext never goes into localStorage and there is no reveal control.
 */

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { Check, Copy, KeyRound, Loader2, Terminal } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  fetchMcpKeys,
  mintMcpKey,
  revokeMcpKey,
  type McpKeySummary,
  type MintedMcpKey,
} from "@/lib/client/mcp-keys-api";
import { useCopiedState } from "@/lib/client/use-copied-state";
import {
  buildCursorMcpConfigJson,
  MCP_LAUNCHER_PATH_PLACEHOLDER,
  maskedApiKey,
} from "@/lib/mcp/cursor-config";
import { cn } from "@/lib/utils";

type SettingsPanelProps = {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
};

type SettingsMcpPanelProps = {
  Panel: ComponentType<SettingsPanelProps>;
};

export function SettingsMcpPanel({ Panel }: SettingsMcpPanelProps) {
  const { copy, isCopied } = useCopiedState();
  const [keys, setKeys] = useState<McpKeySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [minting, setMinting] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [freshKey, setFreshKey] = useState<MintedMcpKey | null>(null);
  const [freshMessage, setFreshMessage] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const result = await fetchMcpKeys();
    if (!result.ok) {
      setLoadError(result.message);
      return;
    }
    setLoadError(null);
    setKeys(result.keys);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await fetchMcpKeys();
      if (cancelled) return;
      setLoading(false);
      if (!result.ok) {
        setLoadError(result.message);
        return;
      }
      setKeys(result.keys);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const oneTimeJson = useMemo(() => {
    if (!freshKey) return "";
    return buildCursorMcpConfigJson({ apiKey: freshKey.apiKey });
  }, [freshKey]);

  const templateJson = useMemo(() => {
    const prefix = keys[0]?.keyPrefix;
    return buildCursorMcpConfigJson({
      apiKey: prefix ? maskedApiKey(prefix) : "cp_...",
    });
  }, [keys]);

  const generate = async () => {
    if (freshKey) {
      toast.error("Copy the key on screen first, then dismiss it.");
      return;
    }
    setMinting(true);
    const result = await mintMcpKey("Cursor");
    setMinting(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setFreshKey(result.key);
    setFreshMessage(result.userMessage);
    setKeys((prev) => [
      {
        id: result.key.id,
        label: result.key.label,
        keyPrefix: result.key.keyPrefix,
        createdAt: result.key.createdAt,
        lastUsedAt: result.key.lastUsedAt,
      },
      ...prev.filter((row) => row.id !== result.key.id),
    ]);
  };

  const dismissFresh = () => {
    setFreshKey(null);
    setFreshMessage(null);
  };

  const revoke = async (id: string) => {
    setRevokingId(id);
    const result = await revokeMcpKey(id);
    setRevokingId(null);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    if (freshKey?.id === id) {
      dismissFresh();
    }
    setKeys((prev) => prev.filter((row) => row.id !== id));
    toast.success(result.message);
    void reload();
  };

  return (
    <div className="space-y-8">
      <Panel
        title="Connect Cursor with MCP"
        description="Describe a contract in Cursor. ChainPilot generates and compiles it, then opens an approval link. You connect a wallet in the browser and sign. ChainPilot never asks for a private key."
      >
        <ol className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
              1
            </span>
            <span>
              Run{" "}
              <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
                npm install --prefix mcp
              </code>{" "}
              once, then keep{" "}
              <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
                npm run dev
              </code>{" "}
              running.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
              2
            </span>
            <span>
              Generate an API key below and copy it immediately. You will not be
              able to see it again.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
              3
            </span>
            <span>
              Run{" "}
              <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
                npm run mcp:config
              </code>{" "}
              for the absolute launcher path, paste the JSON into Cursor →
              Settings → MCP, and set{" "}
              <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
                CHAINPILOT_API_KEY
              </code>{" "}
              to the key you copied.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
              4
            </span>
            <span>
              Ask Cursor for a Fuji vault (or any supported network). Open the
              approval link, connect your wallet, and confirm.
            </span>
          </li>
        </ol>
        <p className="mt-5 text-sm text-muted-foreground">
          Full walkthrough:{" "}
          <Link
            href="/docs/connect-mcp"
            className="font-medium text-foreground underline underline-offset-2"
          >
            Connect MCP
          </Link>
          .
        </p>
      </Panel>

      {freshKey ? (
        <Panel
          title="Copy this key now"
          description="You will not be able to see it again. Paste it into Cursor as CHAINPILOT_API_KEY, then dismiss this panel."
          className="border-primary/35 ring-1 ring-primary/15"
        >
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-foreground">
              {freshMessage ??
                `Copy this API key now. You will not be able to see it again. It starts with ${freshKey.keyPrefix}.`}
            </p>
            <div className="rounded-xl border bg-background/70 p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                API key
              </p>
              <p className="mt-2 break-all font-mono text-sm text-foreground">
                {freshKey.apiKey}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                className="shadow-button"
                onClick={() => {
                  void copy("apiKey", freshKey.apiKey).then((ok) => {
                    if (ok) toast.success("API key copied");
                    else toast.error("Could not copy the API key");
                  });
                }}
              >
                {isCopied("apiKey") ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                {isCopied("apiKey") ? "Copied" : "Copy key"}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  void copy("config", oneTimeJson).then((ok) => {
                    if (ok) toast.success("Cursor config copied");
                    else toast.error("Could not copy the config");
                  });
                }}
              >
                {isCopied("config") ? (
                  <Check className="size-3.5" />
                ) : (
                  <Terminal className="size-3.5" />
                )}
                {isCopied("config") ? "Config copied" : "Copy Cursor JSON"}
              </Button>
              <Button variant="secondary" onClick={dismissFresh}>
                I have copied it
              </Button>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                Replace the launcher path with the absolute path from{" "}
                <code className="font-mono text-[11px]">npm run mcp:config</code>
                . Default placeholder:
              </p>
              <pre className="mt-2 max-h-64 overflow-auto rounded-xl border bg-muted/40 p-4 font-mono text-[11px] leading-5 text-foreground">
                {oneTimeJson}
              </pre>
              <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">
                {MCP_LAUNCHER_PATH_PLACEHOLDER}
              </p>
            </div>
          </div>
        </Panel>
      ) : null}

      <Panel
        title="API keys"
        description="Only the prefix is stored after you dismiss the copy panel. There is no way to reveal the full key again."
        footer={
          <Button
            className="shadow-button"
            onClick={() => void generate()}
            disabled={minting || Boolean(freshKey)}
          >
            {minting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <KeyRound className="size-3.5" />
            )}
            {minting ? "Generating…" : "Generate API key"}
          </Button>
        }
      >
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading keys…</p>
        ) : loadError ? (
          <p className="text-sm text-destructive" role="alert">
            {loadError}
          </p>
        ) : keys.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-background/50 px-5 py-6">
            <p className="text-sm font-medium text-foreground">No active keys</p>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
              Generate a key to connect Cursor. Copy it immediately — refresh
              will only show the prefix.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {keys.map((key) => (
              <li
                key={key.id}
                className={cn(
                  "flex flex-col gap-3 rounded-xl border bg-background/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
                )}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {key.label}
                  </p>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    {key.keyPrefix}…
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Created {new Date(key.createdAt).toLocaleString()}
                    {key.lastUsedAt
                      ? ` · Last used ${new Date(key.lastUsedAt).toLocaleString()}`
                      : ""}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive"
                  disabled={revokingId === key.id}
                  onClick={() => void revoke(key.id)}
                >
                  {revokingId === key.id ? "Revoking…" : "Revoke"}
                </Button>
              </li>
            ))}
          </ul>
        )}

        {!freshKey ? (
          <div className="mt-6">
            <p className="text-xs text-muted-foreground">
              Cursor JSON template. Paste the key you copied, or revoke and
              create a new one. Run{" "}
              <code className="font-mono text-[11px]">npm run mcp:config</code>{" "}
              for the absolute launcher path on this machine.
            </p>
            <pre className="mt-2 max-h-56 overflow-auto rounded-xl border bg-muted/40 p-4 font-mono text-[11px] leading-5 text-foreground">
              {templateJson}
            </pre>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
