"use client";

/**
 * Safety-checks stage: one clear next action + horizontal workspace.
 * Left = what to fill / match · Right = live checklist progress.
 */
import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Loader2,
  Sparkles,
} from "lucide-react";

import { DeployGateList } from "@/components/deploy-gate-list";
import { MainnetRiskToggle } from "@/components/mainnet-risk-toggle";
import { Button } from "@/components/ui/button";
import {
  getSupportedChain,
  getUiEnabledChains,
  type SupportedChain,
} from "@/lib/chains";
import {
  DEPLOY_GATE_ORDER,
  gateById,
} from "@/lib/deploy/preflight";
import type { DeployGateResult } from "@/lib/deploy/types";
import type { ConstructorInput } from "@/lib/pipeline/types";
import { useMainnetRiskAck } from "@/lib/use-mainnet-risk-ack";
import { cn } from "@/lib/utils";
import { useAccount, useChainId, useSwitchChain } from "wagmi";

type DeployGatesStageProps = {
  targetChainId: number;
  targetChain: SupportedChain | undefined;
  needsConstructorArgs: boolean;
  constructorInputs: readonly ConstructorInput[];
  constructorArgs: string[];
  onConstructorArgChange: (index: number, value: string) => void;
  gates: DeployGateResult[];
  switching: boolean;
  onSwitchToTarget: () => void;
  simulating?: boolean;
  errorSlot?: ReactNode;
};

export function DeployGatesStage({
  targetChainId,
  targetChain,
  needsConstructorArgs,
  constructorInputs,
  constructorArgs,
  onConstructorArgChange,
  gates,
  switching,
  onSwitchToTarget,
  simulating,
  errorSlot,
}: DeployGatesStageProps) {
  const next = useMemo(() => firstActionableGate(gates, targetChain), [gates, targetChain]);

  return (
    <section className="flex w-full flex-col gap-4">
      {/* Primary instruction — always visible, no scroll needed to understand */}
      <div
        className={cn(
          "glass flex flex-col gap-3 rounded-2xl border p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-5",
          next.done
            ? "border-success/30"
            : "border-primary/35",
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full",
              next.done
                ? "bg-success/15 text-success"
                : "bg-primary/15 text-primary",
            )}
          >
            {next.done ? (
              <Check className="size-4" strokeWidth={3} />
            ) : (
              <Sparkles className="size-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {next.done ? "Ready" : `Do this now · step ${next.stepIndex}`}
            </p>
            <p className="mt-0.5 text-base font-medium text-foreground">
              {next.title}
            </p>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">
              {next.detail}
            </p>
          </div>
        </div>
        {next.cta === "switch" && targetChain ? (
          <Button
            type="button"
            className="shrink-0 shadow-button"
            disabled={switching}
            onClick={onSwitchToTarget}
          >
            {switching ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Switching…
              </>
            ) : (
              <>
                Switch to {shortChainName(targetChain.name)}
                <ArrowRight className="size-3.5" />
              </>
            )}
          </Button>
        ) : null}
        {next.done ? (
          <p className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-success">
            Advancing to review
            <ArrowRight className="size-3.5" />
          </p>
        ) : null}
      </div>

      {/* Horizontal workspace */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
        <div className="flex flex-col gap-4">
          {needsConstructorArgs ? (
            <div
              id="gate-constructor"
              className={cn(
                "glass rounded-2xl border p-5 shadow-soft",
                next.id === "constructorArgs" &&
                  "ring-2 ring-primary/40 ring-offset-2 ring-offset-background",
              )}
            >
              <p className="text-sm font-medium text-foreground">
                1. Constructor input
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Paste the address this contract needs at create-time (e.g. your
                token). Without it, deploy cannot continue.
              </p>
              <div className="mt-4 space-y-3">
                {constructorInputs.map((input, index) => (
                  <label
                    key={`${input.name}-${index}`}
                    className="flex flex-col gap-1.5"
                  >
                    <span className="text-xs font-medium text-muted-foreground">
                      {humanConstructorLabel(input.name, input.type, index)}
                    </span>
                    <input
                      type="text"
                      value={constructorArgs[index] ?? ""}
                      onChange={(e) =>
                        onConstructorArgChange(index, e.target.value)
                      }
                      placeholder={
                        input.type === "address" ? "0x…" : `Enter ${input.type}`
                      }
                      autoFocus={next.id === "constructorArgs" && index === 0}
                      className="h-11 rounded-xl border border-border bg-background/70 px-3 font-mono text-sm outline-none ring-primary/35 transition focus:ring-2"
                    />
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <div
            id="gate-network"
            className={cn(
              "glass rounded-2xl border p-5 shadow-soft",
              (next.id === "chain" || next.id === "wallet") &&
                "ring-2 ring-primary/40 ring-offset-2 ring-offset-background",
            )}
          >
            <p className="text-sm font-medium text-foreground">
              {needsConstructorArgs ? "2. " : "1. "}
              Wallet network
            </p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Your wallet must be on{" "}
              <span className="font-medium text-foreground">
                {targetChain?.name ?? `chain ${targetChainId}`}
              </span>{" "}
              — the same network you chose at draft.
            </p>
            <div className="mt-4">
              <CompactWalletNetwork
                targetChainId={targetChainId}
                highlightMismatch={next.id === "chain" || next.id === "wallet"}
                onSwitchToTarget={onSwitchToTarget}
                switching={switching}
              />
            </div>
          </div>
        </div>

        <div className="glass rounded-2xl border p-5 shadow-soft lg:sticky lg:top-[4.5rem]">
          <DeployGateList
            gates={gates}
            targetChainId={targetChainId}
            switching={switching}
            onSwitchChain={onSwitchToTarget}
            compact
          />
          {simulating ? (
            <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground" role="status">
              <Loader2 className="size-3 animate-spin" />
              Running dry-run simulation…
            </p>
          ) : null}
        </div>
      </div>

      {errorSlot}
    </section>
  );
}

function CompactWalletNetwork({
  targetChainId,
  highlightMismatch,
  onSwitchToTarget,
  switching,
}: {
  targetChainId: number;
  highlightMismatch: boolean;
  onSwitchToTarget: () => void;
  switching: boolean;
}) {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChain, isPending } = useSwitchChain();
  const { mainnetRiskAcknowledged, setMainnetRiskAcknowledged, hydrated } =
    useMainnetRiskAck();
  const [showOthers, setShowOthers] = useState(false);

  const target = getSupportedChain(targetChainId);
  const current = getSupportedChain(chainId);
  const matches = isConnected && chainId === targetChainId;
  const enabled = getUiEnabledChains(
    hydrated ? mainnetRiskAcknowledged : false,
  );

  if (!isConnected) {
    return (
      <p className="text-sm text-muted-foreground">
        Connect your wallet with the button in the top bar, then come back
        here.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "flex items-start gap-2 rounded-xl border px-3.5 py-3 text-sm",
          matches
            ? "border-success/30 bg-success/5"
            : highlightMismatch
              ? "border-amber-500/40 bg-amber-500/10"
              : "border-border/70 bg-background/40",
        )}
      >
        {matches && target ? (
          <>
            <Check className="mt-0.5 size-4 shrink-0 text-success" />
            <span>
              On <span className="font-medium">{target.name}</span> — matches
              deploy target.
            </span>
          </>
        ) : (
          <div className="flex w-full flex-col gap-3">
            <p className="leading-5">
              Currently on{" "}
              <span className="font-medium">
                {current?.name ?? `chain ${chainId}`}
              </span>
              . Need{" "}
              <span className="font-medium">
                {target?.name ?? `chain ${targetChainId}`}
              </span>
              .
            </p>
            <Button
              type="button"
              size="sm"
              className="w-fit shadow-button"
              disabled={switching || isPending}
              onClick={onSwitchToTarget}
            >
              {switching || isPending ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Switching…
                </>
              ) : (
                <>
                  Switch wallet
                  <ArrowRight className="size-3.5" />
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      {!mainnetRiskAcknowledged || target?.requiresRiskAcknowledgement ? (
        <MainnetRiskToggle
          acknowledged={mainnetRiskAcknowledged}
          hydrated={hydrated}
          onAcknowledgedChange={setMainnetRiskAcknowledged}
        />
      ) : null}

      <button
        type="button"
        onClick={() => setShowOthers((v) => !v)}
        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        Other networks
        <ChevronDown
          className={cn(
            "size-3.5 transition-transform",
            showOthers && "rotate-180",
          )}
        />
      </button>

      {showOthers ? (
        <ul className="overflow-hidden rounded-xl border border-border/70">
          {enabled.map((chain) => {
            const active = chain.id === chainId;
            return (
              <li
                key={chain.id}
                className="border-b border-border/50 last:border-b-0"
              >
                <button
                  type="button"
                  disabled={active || isPending}
                  onClick={() => switchChain?.({ chainId: chain.id })}
                  className={cn(
                    "flex w-full items-center justify-between px-3 py-2 text-left text-sm",
                    active
                      ? "bg-primary/10 text-foreground"
                      : "text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                  )}
                >
                  <span>{chain.name}</span>
                  <span className="font-mono text-[10px]">
                    {active ? "Current" : chain.id}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function firstActionableGate(
  gates: DeployGateResult[],
  target: SupportedChain | undefined,
): {
  id: string | null;
  title: string;
  detail: string;
  cta: "switch" | "fill" | "wait" | null;
  done: boolean;
  stepIndex: number;
} {
  const visible = DEPLOY_GATE_ORDER.map((id) => gateById(gates, id))
    .filter(Boolean)
    .filter((g) => {
      if (!g) return false;
      if (g.id === "immutableAck") return false;
      if (
        g.id === "mainnetRisk" &&
        g.ok &&
        target &&
        !target.requiresRiskAcknowledgement
      ) {
        return false;
      }
      return true;
    }) as DeployGateResult[];

  const blocked = visible.find((g) => !g.ok);
  if (!blocked) {
    return {
      id: null,
      title: "All safety checks passed",
      detail: "Taking you to the final review screen.",
      cta: null,
      done: true,
      stepIndex: visible.length,
    };
  }

  const stepIndex = visible.findIndex((g) => g.id === blocked.id) + 1;

  switch (blocked.id) {
    case "wallet":
      return {
        id: blocked.id,
        title: "Connect your wallet",
        detail: "Use Connect in the top-right, then return to this step.",
        cta: null,
        done: false,
        stepIndex,
      };
    case "chain":
      return {
        id: blocked.id,
        title: `Switch wallet to ${shortChainName(target?.name ?? "deploy network")}`,
        detail:
          "Your wallet is on a different network than this contract’s deploy target.",
        cta: "switch",
        done: false,
        stepIndex,
      };
    case "constructorArgs":
      return {
        id: blocked.id,
        title: "Enter the required constructor value",
        detail:
          "This contract needs an address (or other arg) when it is created. Paste it in the field on the left.",
        cta: "fill",
        done: false,
        stepIndex,
      };
    case "simulation":
      return {
        id: blocked.id,
        title: "Fix the value so simulation can pass",
        detail:
          blocked.message ||
          "The dry-run failed — usually a bad address or wrong network.",
        cta: "fill",
        done: false,
        stepIndex,
      };
    case "balance":
      return {
        id: blocked.id,
        title: "Add a little gas to your wallet",
        detail:
          blocked.message ||
          "You need a small amount of native token to pay for deploy.",
        cta: null,
        done: false,
        stepIndex,
      };
    case "mainnetRisk":
      return {
        id: blocked.id,
        title: "Confirm mainnet risk",
        detail: "Check the box under Wallet network to unlock mainnet.",
        cta: null,
        done: false,
        stepIndex,
      };
    default:
      return {
        id: blocked.id,
        title: blocked.message || "Complete the next checklist item",
        detail: "Follow the highlighted card on the left.",
        cta: null,
        done: false,
        stepIndex,
      };
  }
}

function shortChainName(name: string): string {
  return name
    .replace(" Testnet", "")
    .replace("Avalanche Fuji", "Fuji")
    .replace("Avalanche C-Chain", "C-Chain");
}

function humanConstructorLabel(
  name: string | undefined,
  type: string,
  index: number,
): string {
  const raw = (name || `arg${index}`).replace(/^_/, "");
  const pretty =
    raw.length > 0
      ? raw.charAt(0).toUpperCase() + raw.slice(1)
      : `Argument ${index + 1}`;
  if (type === "address" && /token/i.test(raw)) {
    return `${pretty} address`;
  }
  return `${pretty} · ${type}`;
}
