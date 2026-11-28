"use client";

/**
 * Draft-stage layout matching the deploy design:
 * chat summary + source editor (left) · contract/network panel (right).
 */
import Link from "next/link";
import { MessageSquareText, Rocket } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SupportedChain } from "@/lib/chains";
import { cn } from "@/lib/utils";

type NetworkFamily = "avalanche" | "ethereum" | "base";

const NETWORK_FAMILIES: {
  id: NetworkFamily;
  label: string;
  short: string;
  testnetId: number;
  mainnetId: number | null;
  testnetLabel: string;
  mainnetLabel: string;
}[] = [
  {
    id: "avalanche",
    label: "Avalanche",
    short: "AVAX",
    testnetId: 43_113,
    mainnetId: 43_114,
    testnetLabel: "Fuji",
    mainnetLabel: "Mainnet",
  },
  {
    id: "ethereum",
    label: "Ethereum",
    short: "ETH",
    testnetId: 11_155_111,
    mainnetId: null,
    testnetLabel: "Sepolia",
    mainnetLabel: "Mainnet",
  },
  {
    id: "base",
    label: "Base",
    short: "BASE",
    testnetId: 84_532,
    mainnetId: null,
    testnetLabel: "Sepolia",
    mainnetLabel: "Mainnet",
  },
];

function familyFromChainId(chainId: number): NetworkFamily {
  if (chainId === 43_113 || chainId === 43_114) return "avalanche";
  if (chainId === 11_155_111) return "ethereum";
  if (chainId === 84_532) return "base";
  return "avalanche";
}

function chainIdForFamily(
  family: NetworkFamily,
  wantMainnet: boolean,
): number {
  const entry = NETWORK_FAMILIES.find((f) => f.id === family)!;
  if (wantMainnet && entry.mainnetId != null) return entry.mainnetId;
  return entry.testnetId;
}

type DeployDraftStageProps = {
  draftSummary?: string | null;
  hasDraft: boolean;
  conversionLocked: boolean;
  originalDeploymentId?: string | null;
  contractName: string;
  source: string;
  targetChainId: number;
  targetChain: SupportedChain | undefined;
  compiling: boolean;
  staleArtifacts: boolean;
  onContractNameChange: (value: string) => void;
  onSourceChange: (value: string) => void;
  onChainIdChange: (chainId: number) => void;
  onCompile: () => void;
};

export function DeployDraftStage({
  draftSummary,
  hasDraft,
  conversionLocked,
  originalDeploymentId,
  contractName,
  source,
  targetChainId,
  targetChain,
  compiling,
  staleArtifacts,
  onContractNameChange,
  onSourceChange,
  onChainIdChange,
  onCompile,
}: DeployDraftStageProps) {
  const family = familyFromChainId(targetChainId);
  const familyMeta = NETWORK_FAMILIES.find((f) => f.id === family)!;
  const isMainnet = Boolean(targetChain && !targetChain.isTestnet);
  const lineCount = source ? source.split("\n").length : 0;
  const fileName = `${(contractName.trim() || "Contract").replace(/\s+/g, "")}.sol`;

  const canCompile =
    !compiling &&
    Boolean(source.trim()) &&
    Boolean(contractName.trim()) &&
    Boolean(targetChain);

  return (
    <div className="flex flex-col gap-5">
      {hasDraft && draftSummary && !conversionLocked ? (
        <div className="glass max-w-2xl rounded-2xl border p-4 shadow-soft md:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <MessageSquareText className="size-4 text-primary" />
              Draft from chat
            </div>
            <Link
              href="/chat"
              className="text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              Edit in chat
            </Link>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {draftSummary}
          </p>
        </div>
      ) : null}

      {!hasDraft ? (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
          No draft from chat yet. Generate one on{" "}
          <Link
            href="/chat"
            className="font-medium underline underline-offset-2"
          >
            /chat
          </Link>
          , or paste Solidity below.
        </div>
      ) : null}

      {conversionLocked ? (
        <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-sm text-sky-950 dark:text-sky-100">
          <p className="font-medium">Deploy to another chain</p>
          <p className="mt-1 leading-6">
            Same contract logic will be deployed on{" "}
            <span className="font-medium">
              {targetChain?.name ?? `chain ${targetChainId}`}
            </span>
            . Source is locked (no AI rewrite).
          </p>
          {originalDeploymentId ? (
            <p className="mt-2 font-mono text-[11px] opacity-80">
              originalDeploymentId {originalDeploymentId}
            </p>
          ) : null}
        </div>
      ) : null}

      {targetChain?.warning ? (
        <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
          {targetChain.warning}
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.75fr)]">
        {/* Source column */}
        <section className="flex min-h-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-foreground">
              Solidity source
            </h2>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {lineCount} {lineCount === 1 ? "line" : "lines"}
            </span>
          </div>

          <div className="flex min-h-[22rem] flex-1 flex-col overflow-hidden rounded-2xl border border-ink-border bg-ink shadow-soft">
            <div className="flex items-center gap-2 border-b border-ink-border px-3 py-2.5">
              <span className="size-2 rounded-full bg-primary" />
              <span className="font-mono text-xs text-ink-foreground">
                {fileName}
              </span>
              {conversionLocked ? (
                <span className="ml-auto text-[10px] uppercase tracking-wide text-ink-muted">
                  Locked
                </span>
              ) : null}
            </div>
            <textarea
              value={source}
              onChange={(e) => onSourceChange(e.target.value)}
              disabled={compiling || conversionLocked}
              spellCheck={false}
              aria-label="Solidity source"
              className="min-h-[20rem] flex-1 resize-none bg-transparent px-4 py-3 font-mono text-[12px] leading-5 text-ink-foreground outline-none placeholder:text-ink-muted disabled:opacity-60 md:text-[13px]"
              placeholder="// Paste Solidity here…"
            />
          </div>
        </section>

        {/* Config column */}
        <aside className="glass flex h-fit flex-col gap-5 rounded-2xl border p-5 shadow-soft md:p-6">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Contract name
            </span>
            <input
              type="text"
              value={contractName}
              onChange={(e) => onContractNameChange(e.target.value)}
              disabled={compiling || conversionLocked}
              spellCheck={false}
              className="h-11 rounded-xl border border-border bg-background/70 px-3 font-mono text-sm text-foreground outline-none ring-primary/30 transition focus:ring-2 disabled:opacity-60"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Network
            </span>
            <Select
              value={family}
              disabled={compiling || conversionLocked}
              onValueChange={(value) => {
                const next = value as NetworkFamily;
                onChainIdChange(chainIdForFamily(next, false));
              }}
            >
              <SelectTrigger className="h-11 rounded-xl border-border bg-background/70">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NETWORK_FAMILIES.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    <span className="flex items-center gap-2">
                      <span className="grid size-5 place-items-center rounded-full bg-primary/15 font-mono text-[9px] font-semibold text-primary">
                        {f.short.slice(0, 3)}
                      </span>
                      {f.label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Environment
            </span>
            <div
              role="group"
              aria-label="Testnet or mainnet"
              className="grid grid-cols-2 rounded-full border border-border bg-muted/40 p-1"
            >
              <button
                type="button"
                disabled={compiling || conversionLocked}
                onClick={() =>
                  onChainIdChange(chainIdForFamily(family, false))
                }
                className={cn(
                  "rounded-full px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50",
                  !isMainnet
                    ? "bg-primary text-primary-foreground shadow-button"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {familyMeta.testnetLabel}
              </button>
              <button
                type="button"
                disabled={
                  compiling ||
                  conversionLocked ||
                  familyMeta.mainnetId == null
                }
                onClick={() => {
                  if (familyMeta.mainnetId != null) {
                    onChainIdChange(familyMeta.mainnetId);
                  }
                }}
                className={cn(
                  "rounded-full px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                  isMainnet
                    ? "bg-primary text-primary-foreground shadow-button"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {familyMeta.mainnetLabel}
              </button>
            </div>
            {familyMeta.mainnetId == null ? (
              <p className="text-[11px] text-muted-foreground">
                Mainnet not enabled for {familyMeta.label} in ChainPilot yet.
              </p>
            ) : null}
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Target chain ID
            </span>
            <input
              type="number"
              value={targetChainId}
              onChange={(e) => onChainIdChange(Number(e.target.value))}
              disabled={compiling || conversionLocked}
              className="h-11 rounded-xl border border-border bg-background/70 px-3 font-mono text-sm text-foreground outline-none ring-primary/30 transition focus:ring-2 disabled:opacity-60"
            />
            <span className="text-xs text-muted-foreground">
              {targetChain
                ? targetChain.name
                : "Unsupported chain — pick a supported network"}
              {conversionLocked ? " · locked for conversion" : ""}
            </span>
          </label>

          <Button
            type="button"
            onClick={onCompile}
            disabled={!canCompile}
            className="mt-1 h-12 w-full rounded-xl bg-gradient-primary text-sm font-semibold shadow-button"
          >
            <Rocket className="size-4" />
            {compiling ? "Compiling…" : "Compile & deploy"}
          </Button>

          {staleArtifacts && !compiling ? (
            <p className="text-xs text-amber-800 dark:text-amber-200">
              Draft changed — previous bytecode discarded. Compile again.
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

