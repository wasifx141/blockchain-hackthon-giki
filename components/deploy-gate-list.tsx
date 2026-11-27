"use client";

/**
 * Visual checklist of pre-deploy safety gates.
 */
import {
  DEPLOY_GATE_LABELS,
  DEPLOY_GATE_ORDER,
  FUJI_FAUCET_LINKS,
  gateById,
} from "@/lib/deploy/preflight";
import type { DeployGateResult } from "@/lib/deploy/types";
import { getSupportedChain } from "@/lib/chains";

type DeployGateListProps = {
  gates: DeployGateResult[];
  targetChainId: number;
  onSwitchChain?: () => void;
  switching?: boolean;
};

export function DeployGateList({
  gates,
  targetChainId,
  onSwitchChain,
  switching,
}: DeployGateListProps) {
  const target = getSupportedChain(targetChainId);
  const chainGate = gateById(gates, "chain");
  const balanceGate = gateById(gates, "balance");
  const showFaucets =
    balanceGate &&
    !balanceGate.ok &&
    target?.isTestnet === true &&
    Boolean(balanceGate.message?.includes("Insufficient"));

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
        Safety checks
      </h3>
      <ul className="flex flex-col gap-2">
        {DEPLOY_GATE_ORDER.map((id) => {
          const gate = gateById(gates, id);
          if (!gate) {
            return null;
          }
          // Hide mainnetRisk noise on testnets when already ok with auto-pass.
          if (
            id === "mainnetRisk" &&
            gate.ok &&
            target &&
            !target.requiresRiskAcknowledgement
          ) {
            return null;
          }
          return (
            <li
              key={id}
              className={
                gate.ok
                  ? "rounded-md border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-sm"
                  : "rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm"
              }
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">
                    <span className="mr-2 font-mono text-xs">
                      {gate.ok ? "OK" : "BLOCKED"}
                    </span>
                    {DEPLOY_GATE_LABELS[id]}
                  </p>
                  {gate.message ? (
                    <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                      {gate.message}
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {chainGate && !chainGate.ok && onSwitchChain && target ? (
        <button
          type="button"
          onClick={onSwitchChain}
          disabled={switching}
          className="inline-flex h-10 w-fit items-center justify-center rounded-md bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {switching ? "Switching…" : `Switch to ${target.name}`}
        </button>
      ) : null}

      {showFaucets ? (
        <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
          <p className="font-medium">Get Fuji test AVAX</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            {FUJI_FAUCET_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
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
