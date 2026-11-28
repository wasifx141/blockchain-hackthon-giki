"use client";

/**
 * Settings → MCP: mint a key once, copy it, then show only the prefix.
 * Primary path is remote Streamable HTTP against the deployed app.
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
import { Check, ChevronDown, Copy, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  fetchMcpKeys,
  mintMcpKey,
  revokeMcpKey,
  type McpKeySummary,
  type MintedMcpKey,
} from "@/lib/client/mcp-keys-api";
import { useCopiedState } from "@/lib/client/use-copied-state";
import {
  buildLocalCursorMcpConfigJson,
  buildRemoteCursorMcpConfigJson,
  mcpHttpEndpoint,
  maskedApiKey,
  resolveMcpPublicUrl,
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

function ConfigBlock({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          onClick={onCopy}
        >
          {copied ? (
            <Check className="size-3.5" />
          ) : (
            <Copy className="size-3.5" />
          )}
          {copied ? "Copied" : "Copy JSON"}
        </Button>
      </div>
      <pre className="max-h-64 overflow-auto rounded-xl border bg-muted/40 p-4 font-mono text-[11px] leading-5 text-foreground">
        {value}
      </pre>
    </div>
  );
}

export function SettingsMcpPanel({ Panel }: SettingsMcpPanelProps) {
  const { copy, isCopied } = useCopiedState();
  const [keys, setKeys] = useState<McpKeySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [minting, setMinting] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [freshKey, setFreshKey] = useState<MintedMcpKey | null>(null);
  const [freshMessage, setFreshMessage] = useState<string | null>(null);
  const [publicUrl, setPublicUrl] = useState(() =>
    resolveMcpPublicUrl({
      envUrl: process.env.NEXT_PUBLIC_AVACORE_PUBLIC_URL,
      // Avoid flashing localhost on the deployed site before hydration.
      fallback: "https://your-app.vercel.app",
    }),
  );

  useEffect(() => {
    setPublicUrl(
      resolveMcpPublicUrl({
        envUrl: process.env.NEXT_PUBLIC_AVACORE_PUBLIC_URL,
        browserOrigin: window.location.origin,
      }),
    );
  }, []);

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

  const mcpUrl = useMemo(() => mcpHttpEndpoint(publicUrl), [publicUrl]);

  const oneTimeRemoteJson = useMemo(() => {
    if (!freshKey) return "";
    return buildRemoteCursorMcpConfigJson({
      apiKey: freshKey.apiKey,
      publicUrl,
    });
  }, [freshKey, publicUrl]);

  const templateRemoteJson = useMemo(() => {
    const prefix = keys[0]?.keyPrefix;
    return buildRemoteCursorMcpConfigJson({
      apiKey: prefix ? maskedApiKey(prefix) : "ac_...",
      publicUrl,
    });
  }, [keys, publicUrl]);

  const localTemplateJson = useMemo(() => {
    const prefix = keys[0]?.keyPrefix;
    return buildLocalCursorMcpConfigJson({
      apiKey: prefix ? maskedApiKey(prefix) : "ac_...",
      baseUrl: "http://localhost:3000",
      publicUrl: "http://localhost:3000",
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

  const copyText = (id: string, value: string, success: string) => {
    void copy(id, value).then((ok) => {
      if (ok) toast.success(success);
      else toast.error("Could not copy to the clipboard");
    });
  };

  return (
    <div className="space-y-8">
      <Panel
        title="Connect Cursor with MCP"
        description="Describe a contract in Cursor. AvaCore generates and compiles it, then you confirm and deploy. AvaCore never asks for a private key."
      >
        <ol className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
              1
            </span>
            <span>
              Generate an API key below and copy it immediately. You will not be
              able to see it again.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
              2
            </span>
            <span>
              Copy the remote Cursor MCP config (Streamable HTTP). It points at{" "}
              <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
                {mcpUrl}
              </code>{" "}
              and sends your key in the{" "}
              <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
                Authorization
              </code>{" "}
              header.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
              3
            </span>
            <span>
              Open Cursor → Settings → MCP, add a new server, and paste the JSON.
              Reload the server if Cursor asks.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
              4
            </span>
            <span>
              Ask Cursor for a Fuji vault (or any supported network) and follow
              the confirmation steps.
            </span>
          </li>
        </ol>
        <p className="mt-5 text-sm text-muted-foreground">
          Remote MCP is available at this deployment. Full walkthrough:{" "}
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
          description="You will not be able to see it again. Paste the key into the Cursor config header, then dismiss this panel."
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
                onClick={() =>
                  copyText("apiKey", freshKey.apiKey, "API key copied")
                }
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
                onClick={() =>
                  copyText("config", oneTimeRemoteJson, "Cursor config copied")
                }
              >
                {isCopied("config") ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                {isCopied("config") ? "Config copied" : "Copy Cursor JSON"}
              </Button>
              <Button variant="secondary" onClick={dismissFresh}>
                I have copied it
              </Button>
            </div>
            <ConfigBlock
              label="Cursor MCP config"
              value={oneTimeRemoteJson}
              copied={isCopied("config")}
              onCopy={() =>
                copyText("config", oneTimeRemoteJson, "Cursor config copied")
              }
            />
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
          <div className="mt-6 space-y-6">
            <div>
              <p className="mb-3 text-xs text-muted-foreground">
                Remote Cursor config for this deployment. Replace{" "}
                <code className="font-mono text-[11px]">ac_...</code> with the
                key you copied, or revoke and create a new one.
              </p>
              <ConfigBlock
                label="Remote MCP config"
                value={templateRemoteJson}
                copied={isCopied("template")}
                onCopy={() =>
                  copyText(
                    "template",
                    templateRemoteJson,
                    "Cursor config copied",
                  )
                }
              />
            </div>

            <Collapsible className="group rounded-xl border bg-background/40">
              <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-foreground">
                <span>Local development (stdio)</span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent className="border-t px-4 pb-4 pt-3">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Optional. Use this only when running AvaCore locally. Install
                  with{" "}
                  <code className="font-mono text-[11px]">
                    npm install --prefix mcp
                  </code>
                  , start the app with{" "}
                  <code className="font-mono text-[11px]">npm run dev</code>,
                  then print an absolute launcher path via{" "}
                  <code className="font-mono text-[11px]">
                    npm run mcp:config
                  </code>
                  .
                </p>
                <div className="mt-3">
                  <ConfigBlock
                    label="Local stdio config"
                    value={localTemplateJson}
                    copied={isCopied("local")}
                    onCopy={() =>
                      copyText(
                        "local",
                        localTemplateJson,
                        "Local Cursor config copied",
                      )
                    }
                  />
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
