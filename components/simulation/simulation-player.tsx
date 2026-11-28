"use client";

/**
 * Data-driven animated walkthrough for a SimulationModel.
 */

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";

import {
  ContractStage,
  CountUp,
} from "@/components/simulation/contract-stage";
import { Button } from "@/components/ui/button";
import type { SimulationModel } from "@/lib/simulation/types";
import { cn } from "@/lib/utils";

const STEP_MS = 4200;

function shortAddress(address?: string): string | undefined {
  const trimmed = address?.trim();
  if (!trimmed || !/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
    return undefined;
  }
  return `${trimmed.slice(0, 6)}…${trimmed.slice(-4)}`;
}

export type SimulationPlayerProps = {
  model: SimulationModel;
  /** Deployed contract address — shown as a stage hint when present. */
  contractAddress?: string;
  /** Extra meta shown in the header (overrides model.networkName / standard). */
  networkName?: string;
  className?: string;
  /** Compact layout for embed in review/success panels. */
  compact?: boolean;
};

export function SimulationPlayer({
  model,
  contractAddress,
  networkName,
  className,
  compact = false,
}: SimulationPlayerProps) {
  const [i, setI] = useState(-1);
  const [playing, setPlaying] = useState(true);
  const steps = model.steps;

  useEffect(() => {
    setI(-1);
    setPlaying(true);
  }, [model.contractName, model.steps.length, contractAddress]);

  useEffect(() => {
    if (!playing) return;
    if (i >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setI((n) => n + 1), i < 0 ? 900 : STEP_MS);
    return () => clearTimeout(t);
  }, [i, playing, steps.length]);

  const cur = i >= 0 ? steps[i] : null;
  const user = cur?.userBalance ?? model.initialBalances.user;
  const vault = cur?.contractBalance ?? model.initialBalances.contract;
  const go = (n: number) => {
    setPlaying(false);
    setI(Math.max(0, Math.min(steps.length - 1, n)));
  };
  const restart = () => {
    setI(-1);
    setPlaying(true);
  };
  const done = i === steps.length - 1;
  const addressHint = shortAddress(contractAddress);
  const network = networkName ?? model.networkName;
  const meta: Array<[string, string]> = [];
  if (network) meta.push(["Network", network]);
  if (model.standard) meta.push(["Standard", model.standard]);
  meta.push(["Token", model.tokenSymbol]);

  return (
    <div className={cn(compact ? "space-y-6" : "space-y-11", className)}>
      {!compact ? (
        <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">How this contract works</p>
            <h1 className="mt-4 font-display text-4xl leading-none text-foreground sm:text-5xl">
              {model.contractName}
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
              {model.summary}
            </p>
          </div>
          {meta.length > 0 ? (
            <dl className="flex flex-wrap gap-x-8 gap-y-4 text-sm">
              {meta.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="mt-1 whitespace-nowrap text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </header>
      ) : (
        <div>
          <p className="eyebrow">Simulation</p>
          <h2 className="mt-2 font-display text-2xl text-foreground">
            {model.contractName}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {model.summary}
          </p>
        </div>
      )}

      <div
        className={cn(
          "grid gap-8",
          compact
            ? "lg:grid-cols-1"
            : "lg:grid-cols-[minmax(0,1fr)_360px]",
        )}
      >
        <div className="min-w-0 space-y-6">
          <ContractStage
            flow={cur?.flow ?? "none"}
            step={i}
            paused={cur?.paused ?? false}
            user={user}
            vault={vault}
            contractName={model.contractName}
            tokenSymbol={model.tokenSymbol}
            layers={model.layers}
            leftActor={model.leftActor}
            rightActor={model.rightActor}
            addressHint={addressHint}
            flowLabel={cur?.flowLabel}
          />
          <div className="glass flex items-center justify-between gap-4 rounded-2xl border px-6 py-4">
            <AnimatePresence mode="wait">
              <motion.p
                key={i}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.35 }}
                className="truncate font-mono text-xs text-muted-foreground"
              >
                {cur ? cur.tx : "ready · waiting to start"}
              </motion.p>
            </AnimatePresence>
            <p className="shrink-0 text-xs text-muted-foreground">
              Balance{" "}
              <CountUp value={vault} className="text-foreground" />{" "}
              {model.tokenSymbol}
            </p>
          </div>
        </div>

        <aside className="glass flex flex-col rounded-[2rem] border p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <p className="eyebrow">
              Step {Math.max(i + 1, 1)} of {steps.length}
            </p>
            <div className="h-1 w-24 overflow-hidden rounded-full bg-muted">
              <motion.div
                className="h-full bg-primary"
                animate={{
                  width: `${((i + 1) / steps.length) * 100}%`,
                }}
                transition={{ duration: 0.6 }}
              />
            </div>
          </div>

          <ol className="mt-8 space-y-2">
            {steps.map((s, n) => (
              <li key={`${n}-${s.title}`}>
                <button
                  type="button"
                  onClick={() => go(n)}
                  className={cn(
                    "w-full rounded-2xl px-4 py-4 text-left transition-all duration-500",
                    n === i ? "bg-accent" : "hover:bg-accent/50",
                    n < i && "opacity-50",
                    n > i && "opacity-70",
                  )}
                >
                  <div className="flex items-center gap-4">
                    <span
                      className={cn(
                        "grid size-7 shrink-0 place-items-center rounded-full border font-mono text-[11px] transition-colors",
                        n === i
                          ? "border-primary text-primary"
                          : "text-muted-foreground",
                      )}
                    >
                      {n + 1}
                    </span>
                    <span className="text-sm font-medium text-foreground">
                      {s.title}
                    </span>
                  </div>
                  <AnimatePresence initial={false}>
                    {n === i ? (
                      <motion.p
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{
                          duration: 0.45,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="overflow-hidden pl-11 text-sm leading-relaxed text-muted-foreground"
                      >
                        <span className="block pt-2">{s.body}</span>
                      </motion.p>
                    ) : null}
                  </AnimatePresence>
                </button>
              </li>
            ))}
          </ol>

          <div className="mt-auto flex items-center gap-2 pt-8">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous step"
              onClick={() => go(i - 1)}
              disabled={i <= 0}
            >
              <ChevronLeft />
            </Button>
            <Button
              className="flex-1 shadow-(--shadow-button)"
              onClick={() => (done ? restart() : setPlaying((p) => !p))}
            >
              {done ? (
                <>
                  <RotateCcw /> Replay
                </>
              ) : playing ? (
                <>
                  <Pause /> Pause
                </>
              ) : (
                <>
                  <Play /> Play
                </>
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next step"
              onClick={() => go(i + 1)}
              disabled={done}
            >
              <ChevronRight />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Restart"
              onClick={restart}
            >
              <RotateCcw />
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
