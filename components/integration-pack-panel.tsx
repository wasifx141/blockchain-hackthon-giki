"use client";

/**
 * Copy / download UI for the ChainPilot integration pack.
 */
import { useMemo, useState } from "react";

import { useCopiedState } from "@/lib/client/use-copied-state";
import {
  buildIntegrationPack,
  buildIntegrationZip,
  downloadBlob,
} from "@/lib/integration/build-integration-pack";
import type { IntegrationPackSource } from "@/lib/integration/types";

type IntegrationPackPanelProps = {
  record: IntegrationPackSource;
  /** Compact layout under the success card. */
  compact?: boolean;
};

export function IntegrationPackPanel({
  record,
  compact = false,
}: IntegrationPackPanelProps) {
  const pack = useMemo(() => buildIntegrationPack(record), [record]);
  const { copy, isCopied, error, clearError } = useCopiedState();
  const [zipBusy, setZipBusy] = useState(false);
  const [zipDone, setZipDone] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);

  async function handleCopy(key: string, content: string) {
    clearError();
    setZipError(null);
    await copy(key, content);
  }

  async function handleDownloadZip() {
    clearError();
    setZipError(null);
    setZipDone(false);
    setZipBusy(true);
    try {
      const blob = await buildIntegrationZip(pack);
      downloadBlob(blob, `${pack.zipBasename}.zip`);
      setZipDone(true);
      window.setTimeout(() => setZipDone(false), 2000);
    } catch (err) {
      setZipError(
        err instanceof Error ? err.message : "Could not build the zip file.",
      );
    } finally {
      setZipBusy(false);
    }
  }

  return (
    <div
      className={
        compact
          ? "flex flex-col gap-3"
          : "flex flex-col gap-4 rounded-lg border border-border bg-card px-4 py-4"
      }
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-medium text-foreground">
            Integration pack
          </h3>
          <p className="text-xs leading-5 text-muted-foreground">
            Copy each artifact or download a zip for {record.contractName}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleDownloadZip()}
          disabled={zipBusy}
          className="mt-2 inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50 sm:mt-0"
        >
          {zipBusy
            ? "Preparing zip…"
            : zipDone
              ? "Downloaded"
              : "Download integration pack"}
        </button>
      </div>

      <ul className="flex flex-col gap-2">
        {pack.files.map((file) => {
          const key = file.filename;
          return (
            <li
              key={key}
              className="flex flex-col gap-2 rounded-md border border-border px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {file.label}
                </p>
                <p className="text-xs text-muted-foreground">
                  {file.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(key, file.content)}
                className="inline-flex h-8 w-fit shrink-0 items-center justify-center rounded-md border border-border px-3 text-xs font-medium text-foreground hover:bg-muted"
              >
                {isCopied(key) ? "Copied" : "Copy"}
              </button>
            </li>
          );
        })}
      </ul>

      {!compact && (
        <details className="rounded-md border border-dashed border-border px-3 py-2 dark:border-border">
          <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
            Preview wire-it prompt
          </summary>
          <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-5 text-foreground">
            {pack.files.find((f) => f.filename === "WIRE_IT_PROMPT.md")?.content}
          </pre>
        </details>
      )}

      {error || zipError ? (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {error ?? zipError}
        </p>
      ) : null}
    </div>
  );
}
