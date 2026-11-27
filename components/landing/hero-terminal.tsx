"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { ChainIcon } from "@/components/app/chain-icon";

const prompt = "Reward token called Orbit. 100M supply, holders can burn.";
const log = [
  ["resolve", "template → ERC20 + ERC20Burnable (OpenZeppelin 5.1)"],
  ["compile", "solc 0.8.24 · optimizer 200 runs · 1.8 kB"],
  ["audit", "14 / 14 checks passed · 0 warnings"],
  ["sign", "0x7aF3…19bE approved in wallet"],
  ["deploy", "arbitrum · block 284,019,442 · 0.00041 ETH"],
] as const;

export function HeroTerminal() {
  const [typed, setTyped] = useState(prompt.length);
  const [lines, setLines] = useState<number>(log.length);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setTyped(0);
    setLines(0);
    let t = 0;
    const id = setInterval(() => {
      t++;
      setTyped(Math.min(prompt.length, t));
      if (t > prompt.length)
        setLines(Math.min(log.length, Math.floor((t - prompt.length) / 8)));
      if (t > prompt.length + log.length * 8) clearInterval(id);
    }, 28);
    return () => clearInterval(id);
  }, []);

  const done = lines >= log.length;

  return (
    <div className="relative">
      <div className="overflow-hidden rounded-3xl border border-ink-border bg-ink text-ink-foreground shadow-elevated">
        <div className="flex items-center justify-between border-b border-ink-border px-6 py-3.5">
          <span className="font-mono text-[11px] text-ink-muted">
            chainpilot · session 0412
          </span>
          <span className="flex items-center gap-2 font-mono text-[11px] text-ink-muted">
            <span className="size-1.5 rounded-full bg-success" /> live
          </span>
        </div>
        <div className="space-y-6 p-7 font-mono text-[12.5px] leading-6">
          <div>
            <span className="text-primary-glow">you ›</span>{" "}
            {prompt.slice(0, typed)}
            {typed < prompt.length && (
              <span className="animate-caret ml-px inline-block h-4 w-1.5 translate-y-0.5 bg-ink-foreground" />
            )}
          </div>
          <ol className="space-y-1.5 border-l border-ink-border pl-6">
            {log.slice(0, lines).map(([k, v]) => (
              <li
                key={k}
                className="animate-fade-up grid grid-cols-[72px_minmax(0,1fr)] gap-4"
              >
                <span className="text-ink-muted">{k}</span>
                <span className="truncate">
                  <Check className="mr-1.5 inline size-3 text-success" />
                  {v}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div
        className={`glass absolute -bottom-28 left-10 w-72 rounded-2xl border p-6 shadow-elevated transition-all duration-500 md:-left-8 ${done ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
      >
        <div className="flex items-center gap-4">
          <ChainIcon chain="arbitrum" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              Orbit (ORB) is live
            </p>
            <p className="truncate font-mono text-[11px] text-muted-foreground">
              0x3B8e2D7f1A9c…6A3c8E5b
            </p>
          </div>
        </div>
        <div className="mt-3 flex gap-2 border-t pt-4 text-[11px] text-muted-foreground">
          {["Verified", "ABI", "SDK"].map((x) => (
            <span
              key={x}
              className="rounded-full bg-success-soft px-3 py-0.5 font-medium text-success"
            >
              ✓ {x}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
