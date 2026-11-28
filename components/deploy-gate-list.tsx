"use client";

/**
 * Compact pre-deploy checklist for the right column of the gates stage.
 */
import { Check, Circle, Loader2 } from "lucide-react";

import {
  DEPLOY_GATE_LABELS,
  DEPLOY_GATE_ORDER,
  FUJI_FAUCET_LINKS,
  gateById,
} from "@/lib/deploy/preflight";
import type { DeployGateResult } from "@/lib/deploy/types";
import { getSupportedChain } from "@/lib/chains";
import { cn } from "@/lib/utils";

type DeployGateListProps = {
  gates: DeployGateResult[];
  targetChainId: number;
  onSwitchChain?: () => void;
  switching?: boolean;
  /** Tighter layout for the side column. */
  compact?: boolean;
};

export function DeployGateList({
  gates,
  targetChainId,
  onSwitchChain,
  switching,
  compact,
}: DeployGateListProps) {
  const target = getSupportedChain(targetChainId);
  const chainGate = gateById(gates, "chain");
  const balanceGate = gateById(gates, "balance");
  const showFaucets =
    balanceGate &&
    !balanceGate.ok &&
    target?.isTestnet === true &&
    Boolean(balanceGate.message?.includes("Insufficient"));

  const visible = DEPLOY_GATE_ORDER.map((id) => {
    const gate = gateById(gates, id);
    if (!gate) return null;
    if (
      id === "mainnetRisk" &&
      gate.ok &&
      target &&
      !target.requiresRiskAcknowledgement
    ) {
      return null;
    }
    if (id === "immutableAck") return null;
    return gate;
  }).filter(Boolean) as DeployGateResult[];

  const passed = visible.filter((g) => g.ok).length;
  const firstBlocked = visible.find((g) => !g.ok);

  return (
    <div className={cn("flex flex-col", compact ? "gap-3" : "gap-4")}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-foreground">Progress</h3>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {passed}/{visible.length}
        </span>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-gradient-primary transition-[width] duration-500"
          style={{
            width: `${visible.length ? (passed / visible.length) * 100 : 0}%`,
          }}
        />
      </div>

      <ul className="space-y-1">
        {visible.map((gate) => {
          const isNext = firstBlocked?.id === gate.id;
          return (
            <li
              key={gate.id}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm",
                isNext && "bg-primary/10",
              )}
            >
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full",
                  gate.ok
                    ? "bg-success/15 text-success"
                    : isNext
                      ? "bg-primary/20 text-primary"
                      : "bg-muted text-muted-foreground",
                )}
              >
                {gate.ok ? (
                  <Check className="size-3" strokeWidth={3} />
                ) : (
                  <Circle className="size-2 fill-current" />
                )}
              </span>
              <span
                className={cn(
                  "min-w-0 truncate",
                  gate.ok
                    ? "text-muted-foreground"
                    : isNext
                      ? "font-medium text-foreground"
                      : "text-muted-foreground",
                )}
              >
                {DEPLOY_GATE_LABELS[gate.id]}
              </span>
            </li>
          );
        })}
      </ul>

      {chainGate && !chainGate.ok && onSwitchChain && target && !compact ? (
        <button
          type="button"
          onClick={onSwitchChain}
          disabled={switching}
          className="inline-flex h-10 w-fit items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-button disabled:opacity-50"
        >
          {switching ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Switching…
            </>
          ) : (
            `Switch to ${target.name}`
          )}
        </button>
      ) : null}

      {showFaucets ? (
        <div className="rounded-xl border border-border/70 px-3 py-2.5 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">Need test AVAX?</p>
          <ul className="mt-1 space-y-1">
            {FUJI_FAUCET_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline underline-offset-2"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
