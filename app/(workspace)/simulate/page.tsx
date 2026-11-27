"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ContractStage,
  CountUp,
  type Flow,
} from "@/components/simulation/contract-stage";
import { cn } from "@/lib/utils";

type Step = {
  title: string;
  body: string;
  flow: Flow;
  paused: boolean;
  user: number;
  vault: number;
  tx: string;
};

/** Dummy CommunityVault walkthrough — not tied to a real deployment. */
const steps: Step[] = [
  {
    title: "Contributor deposits 5 AVAX",
    body: "Five AVAX travel from the contributor's wallet into deposit(). The contract records them under their address and the vault balance rises.",
    flow: "deposit",
    paused: false,
    user: 7,
    vault: 8.2,
    tx: "deposit() · 5.00 AVAX",
  },
  {
    title: "Owner pauses the contract",
    body: "The owner signs pause(). The pause gate closes and a barrier drops in front of deposits. Nothing already in the vault is touched.",
    flow: "pause",
    paused: true,
    user: 7,
    vault: 8.2,
    tx: "pause() · onlyOwner",
  },
  {
    title: "New deposits are blocked",
    body: "The contributor tries to deposit again. The tokens hit the barrier and bounce back to their wallet. Pause only stops new money coming in.",
    flow: "blocked",
    paused: true,
    user: 7,
    vault: 8.2,
    tx: "deposit() · reverted: paused",
  },
  {
    title: "Withdrawals still work",
    body: "While paused, the contributor withdraws 2 AVAX. withdraw() has no pause check, so contributors can always take out their own money.",
    flow: "withdraw",
    paused: true,
    user: 9,
    vault: 6.2,
    tx: "withdraw() · 2.00 AVAX",
  },
  {
    title: "Final state",
    body: "The vault holds 6.2 AVAX: 3 from this contributor and 3.2 from others. Deposits stay closed until the owner unpauses; withdrawals stay open.",
    flow: "none",
    paused: true,
    user: 9,
    vault: 6.2,
    tx: "state · settled",
  },
];

const START = { user: 12, vault: 3.2 };
const STEP_MS = 4200;

export default function SimulatePage() {
  const [i, setI] = useState(-1);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    if (i >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setI((n) => n + 1), i < 0 ? 900 : STEP_MS);
    return () => clearTimeout(t);
  }, [i, playing]);

  const cur = i >= 0 ? steps[i] : null;
  const user = cur?.user ?? START.user;
  const vault = cur?.vault ?? START.vault;
  const go = (n: number) => {
    setPlaying(false);
    setI(Math.max(0, Math.min(steps.length - 1, n)));
  };
  const restart = () => {
    setI(-1);
    setPlaying(true);
  };
  const done = i === steps.length - 1;

  return (
    <div className="mx-auto max-w-7xl px-6 py-11 md:px-11">
      <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="eyebrow">How this contract works</p>
          <h1 className="mt-4 font-display text-4xl leading-none text-foreground sm:text-5xl">
            CommunityVault
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
            A shared vault on Avalanche. Anyone can deposit AVAX, the owner can
            pause new deposits in an emergency, and every contributor can always
            withdraw what they put in.
          </p>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-4 text-sm">
          {(
            [
              ["Network", "Avalanche Fuji"],
              ["Standard", "Custom vault"],
              ["Audit", "14 / 14 passed"],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="mt-1 whitespace-nowrap text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="mt-11 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <ContractStage
            flow={cur?.flow ?? "none"}
            step={i}
            paused={cur?.paused ?? false}
            user={user}
            vault={vault}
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
              Vault <CountUp value={vault} className="text-foreground" /> AVAX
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
                animate={{ width: `${((i + 1) / steps.length) * 100}%` }}
                transition={{ duration: 0.6 }}
              />
            </div>
          </div>

          <ol className="mt-8 space-y-2">
            {steps.map((s, n) => (
              <li key={s.title}>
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
                    {n === i && (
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
                    )}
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
