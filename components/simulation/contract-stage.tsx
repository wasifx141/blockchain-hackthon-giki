"use client";

import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
} from "framer-motion";
import { useEffect } from "react";
import { Lock, LockOpen, ShieldCheck, Wallet } from "lucide-react";

import type {
  SimulationActor,
  SimulationFlow,
  SimulationLayer,
  SimulationModel,
} from "@/lib/simulation/types";
import { cn } from "@/lib/utils";

export type Flow = SimulationFlow;
type Layer = "deposit" | "guard" | "withdraw" | null;

const EASE = [0.22, 1, 0.36, 1] as const;
const LANE = { deposit: 34, guard: 52, withdraw: 70 };

export function CountUp({
  value,
  decimals = 2,
  className,
}: {
  value: number;
  decimals?: number;
  className?: string;
}) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => v.toFixed(decimals));
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.8, delay: 0.6, ease: EASE });
    return () => c.stop();
  }, [value, mv]);
  return (
    <motion.span className={cn("tabular-nums", className)}>{text}</motion.span>
  );
}

function Token({
  path,
  top,
  delay,
  dir,
  duration = 1.6,
  times,
}: {
  path: number[];
  top: number;
  delay: number;
  dir: 1 | -1;
  duration?: number;
  times?: number[];
}) {
  return (
    <motion.span
      aria-hidden
      className="absolute z-20 -translate-y-1/2"
      style={{ top: `${top}%` }}
      initial={{ left: `${path[0]}%`, opacity: 0 }}
      animate={{
        left: path.map((p) => `${p}%`),
        opacity: path.map((_, i) =>
          i === 0 || i === path.length - 1 ? 0 : 1,
        ),
      }}
      transition={{
        duration,
        delay,
        ease: "easeInOut",
        ...(times ? { times } : {}),
      }}
    >
      <span
        className={cn(
          "flex items-center",
          dir === -1 && "flex-row-reverse",
        )}
      >
        <span
          className={cn(
            "h-px w-8 from-transparent to-primary/70",
            dir === 1 ? "bg-linear-to-r" : "bg-linear-to-l",
          )}
        />
        <span className="size-2.5 rounded-full bg-primary shadow-[0_0_14px_4px_color-mix(in_oklab,var(--primary)_55%,transparent)]" />
      </span>
    </motion.span>
  );
}

function Flows({ flow, k }: { flow: Flow; k: string }) {
  const n = (c: number, f: (i: number) => React.ReactNode) =>
    Array.from({ length: c }, (_, i) => f(i));
  return (
    <AnimatePresence>
      <motion.div
        key={k}
        className="pointer-events-none absolute inset-0"
        exit={{ opacity: 0 }}
      >
        {flow === "deposit" &&
          n(5, (i) => (
            <Token
              key={i}
              path={[16, 26, 36]}
              top={LANE.deposit}
              delay={0.2 + i * 0.28}
              dir={1}
            />
          ))}
        {flow === "withdraw" &&
          n(4, (i) => (
            <Token
              key={i}
              path={[36, 26, 16]}
              top={LANE.withdraw}
              delay={0.2 + i * 0.3}
              dir={-1}
            />
          ))}
        {flow === "pause" && (
          <Token path={[84, 74, 66]} top={LANE.guard} delay={0.2} dir={-1} />
        )}
        {flow === "blocked" &&
          n(3, (i) => (
            <Token
              key={i}
              path={[16, 25, 20]}
              top={LANE.deposit}
              delay={0.2 + i * 0.35}
              dir={1}
              duration={1.4}
              times={[0, 0.7, 1]}
            />
          ))}
      </motion.div>
    </AnimatePresence>
  );
}

function Rail({
  from,
  to,
  top,
  live,
}: {
  from: number;
  to: number;
  top: number;
  live: boolean;
}) {
  return (
    <div
      aria-hidden
      className="absolute h-px"
      style={{ left: `${from}%`, width: `${to - from}%`, top: `${top}%` }}
    >
      <div className="h-px w-full bg-border" />
      <motion.div
        className="absolute inset-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"
        animate={{ opacity: live ? 1 : 0 }}
        transition={{ duration: 0.6 }}
      />
    </div>
  );
}

function SideNode({
  icon: Icon,
  label,
  sub,
  value,
  tokenSymbol,
  active,
  side,
}: {
  icon: typeof Wallet;
  label: string;
  sub?: string;
  value?: number;
  tokenSymbol: string;
  active: boolean;
  side: "l" | "r";
}) {
  return (
    <motion.div
      className={cn(
        "absolute top-[24%] z-10 flex h-[56%] w-[15%] flex-col items-center justify-center gap-3 rounded-[1.75rem] border glass text-center",
        side === "l" ? "left-[1%]" : "right-[1%]",
      )}
      animate={{ y: [0, -4, 0], opacity: active ? 1 : 0.7 }}
      transition={{
        y: {
          duration: 5,
          repeat: Infinity,
          ease: "easeInOut",
          delay: side === "l" ? 0 : 1.5,
        },
        opacity: { duration: 0.6 },
      }}
    >
      <span
        className={cn(
          "grid size-9 place-items-center rounded-2xl bg-muted transition-colors duration-500 sm:size-11",
          active ? "text-primary" : "text-foreground",
        )}
      >
        <Icon className="size-4 sm:size-5" />
      </span>
      <div className="px-1">
        <p className="text-[11px] font-medium text-foreground sm:text-sm">
          {label}
        </p>
        {sub ? (
          <p className="mt-0.5 hidden font-mono text-[10px] text-muted-foreground sm:block">
            {sub}
          </p>
        ) : null}
      </div>
      {value !== undefined ? (
        <p className="text-[11px] text-foreground sm:text-sm">
          <CountUp value={value} />{" "}
          <span className="hidden text-muted-foreground sm:inline">
            {tokenSymbol}
          </span>
        </p>
      ) : null}
    </motion.div>
  );
}

function LogicLayer({
  name,
  fn,
  note,
  lit,
  tone = "on",
  children,
  top,
}: {
  name: string;
  fn: string;
  note: string;
  lit: boolean;
  tone?: "on" | "off";
  children?: React.ReactNode;
  top: number;
}) {
  return (
    <motion.div
      className="absolute inset-x-[7%] flex h-[13%] -translate-y-1/2 items-center gap-3 rounded-xl border px-3 sm:px-4"
      style={{ top: `${top}%` }}
      animate={{
        backgroundColor: lit
          ? "color-mix(in oklab, var(--primary) 12%, transparent)"
          : "color-mix(in oklab, var(--foreground) 2%, transparent)",
        borderColor: lit
          ? tone === "on"
            ? "color-mix(in oklab, var(--primary) 45%, transparent)"
            : "color-mix(in oklab, var(--warning) 45%, transparent)"
          : "color-mix(in oklab, var(--foreground) 7%, transparent)",
      }}
      transition={{ duration: 0.6, ease: EASE }}
    >
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-full transition-colors duration-500",
          lit
            ? tone === "on"
              ? "bg-primary"
              : "bg-warning"
            : "bg-muted-foreground/40",
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-[10px] text-foreground sm:text-xs">
          {fn}
        </p>
        <p className="hidden truncate text-[10px] text-muted-foreground sm:block">
          {name} · {note}
        </p>
      </div>
      {children}
    </motion.div>
  );
}

function ContractFrame({
  layer,
  paused,
  flow,
  vault,
  contractName,
  addressHint,
  tokenSymbol,
  layers,
}: {
  layer: Layer;
  paused: boolean;
  flow: Flow;
  vault: number;
  contractName: string;
  addressHint?: string;
  tokenSymbol: string;
  layers: [SimulationLayer, SimulationLayer, SimulationLayer];
}) {
  const [ingress, gate, egress] = layers;
  return (
    <div className="absolute inset-y-[8%] left-[26%] right-[26%] z-10">
      <motion.div
        aria-hidden
        className="absolute -inset-[12%] rounded-full bg-primary/20 blur-3xl"
        animate={{ opacity: paused ? 0.25 : [0.5, 0.8, 0.5] }}
        transition={{
          duration: paused ? 0.8 : 5,
          repeat: paused ? 0 : Infinity,
          ease: "easeInOut",
        }}
      />

      <div
        aria-hidden
        className="absolute inset-0 translate-x-2 translate-y-2 rounded-[1.5rem] border opacity-40"
      />
      <div
        aria-hidden
        className="absolute inset-0 translate-x-1 translate-y-1 rounded-[1.5rem] border opacity-60"
      />
      <div className="glass absolute inset-0 overflow-hidden rounded-[1.5rem] border">
        <div aria-hidden className="absolute inset-0 bg-grid opacity-[0.12]" />
        {[
          "left-3 top-3 border-l border-t",
          "right-3 top-3 border-r border-t",
          "left-3 bottom-3 border-l border-b",
          "right-3 bottom-3 border-r border-b",
        ].map((c) => (
          <span
            key={c}
            aria-hidden
            className={cn("absolute size-3 border-foreground/25", c)}
          />
        ))}
        <div className="absolute inset-x-[7%] top-[6%] flex items-center justify-between gap-2">
          <p className="truncate text-[11px] font-medium text-foreground sm:text-sm">
            {contractName}
          </p>
          {addressHint ? (
            <p className="hidden font-mono text-[10px] text-muted-foreground sm:block">
              {addressHint}
            </p>
          ) : null}
        </div>

        <div
          aria-hidden
          className="absolute bottom-[22%] right-[4%] top-[26%] w-px bg-border"
        />
        <motion.span
          aria-hidden
          className="absolute right-[4%] size-1.5 -translate-y-1/2 translate-x-1/2 rounded-full bg-primary"
          animate={{
            top:
              layer === "deposit"
                ? "34%"
                : layer === "guard"
                  ? "52%"
                  : layer === "withdraw"
                    ? "70%"
                    : "52%",
            opacity: layer ? 1 : 0.3,
          }}
          transition={{ duration: 0.8, ease: EASE }}
        />

        <LogicLayer
          top={34}
          fn={ingress.fn}
          name={ingress.name}
          note={paused ? ingress.notePaused : ingress.noteOpen}
          lit={layer === "deposit"}
          tone={flow === "blocked" ? "off" : "on"}
        >
          <span className="font-mono text-[10px] text-muted-foreground">
            +bal
          </span>
        </LogicLayer>
        <LogicLayer
          top={52}
          fn={gate.fn}
          name={gate.name}
          note={paused ? gate.notePaused : gate.noteOpen}
          lit={layer === "guard"}
        >
          <motion.span
            animate={{ rotate: paused ? 0 : -8 }}
            className={cn(
              "transition-colors duration-500",
              paused ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {paused ? (
              <Lock className="size-3.5" />
            ) : (
              <LockOpen className="size-3.5" />
            )}
          </motion.span>
        </LogicLayer>
        <LogicLayer
          top={70}
          fn={egress.fn}
          name={egress.name}
          note={paused ? egress.notePaused : egress.noteOpen}
          lit={layer === "withdraw"}
        >
          <span className="font-mono text-[10px] text-muted-foreground">
            −bal
          </span>
        </LogicLayer>

        <div className="absolute inset-x-[7%] bottom-[6%] flex items-end justify-between gap-2 border-t pt-2">
          <p className="eyebrow hidden sm:block">Contract balance</p>
          <p className="text-sm text-foreground sm:text-xl">
            <CountUp value={vault} />{" "}
            <span className="text-[10px] text-muted-foreground sm:text-xs">
              {tokenSymbol}
            </span>
          </p>
        </div>
      </div>

      <AnimatePresence>
        {paused ? (
          <motion.span
            key="bar"
            aria-hidden
            className="absolute -left-1 z-20 w-1 -translate-y-1/2 rounded-full bg-foreground shadow-[0_0_16px_2px_color-mix(in_oklab,var(--foreground)_35%,transparent)]"
            style={{ top: `${((LANE.deposit - 8) / 84) * 100}%` }}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "16%", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.7, ease: EASE }}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function defaultFlowLabel(
  flow: Flow,
  tokenSymbol: string,
): { text: string; top: number; left: number } | null {
  switch (flow) {
    case "deposit":
      return {
        text: `Inbound · ${tokenSymbol}`,
        top: LANE.deposit - 9,
        left: 21,
      };
    case "pause":
      return {
        text: "Deposits paused",
        top: LANE.guard - 9,
        left: 79,
      };
    case "blocked":
      return {
        text: "Deposits blocked",
        top: LANE.deposit - 9,
        left: 21,
      };
    case "withdraw":
      return {
        text: `Withdraw · ${tokenSymbol}`,
        top: LANE.withdraw + 9,
        left: 21,
      };
    default:
      return null;
  }
}

export type ContractStageProps = {
  flow: Flow;
  step: number;
  paused: boolean;
  user: number;
  vault: number;
  contractName: string;
  tokenSymbol: string;
  layers: SimulationModel["layers"];
  leftActor: SimulationActor;
  rightActor: SimulationActor;
  addressHint?: string;
  flowLabel?: string;
};

export function ContractStage({
  flow,
  step,
  paused,
  user,
  vault,
  contractName,
  tokenSymbol,
  layers,
  leftActor,
  rightActor,
  addressHint,
  flowLabel,
}: ContractStageProps) {
  const layer: Layer =
    flow === "deposit" || flow === "blocked"
      ? "deposit"
      : flow === "pause"
        ? "guard"
        : flow === "withdraw"
          ? "withdraw"
          : null;

  const fallback = defaultFlowLabel(flow, tokenSymbol);
  const label =
    flow === "none"
      ? null
      : {
          text: flowLabel?.trim() || fallback?.text || "",
          top: fallback?.top ?? LANE.deposit - 9,
          left: fallback?.left ?? 21,
        };

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[2rem] border bg-card/30 sm:aspect-[16/11]">
      <div aria-hidden className="absolute inset-0 bg-grid opacity-[0.06]" />
      <Rail
        from={16}
        to={26}
        top={LANE.deposit}
        live={flow === "deposit" || flow === "blocked"}
      />
      <Rail
        from={16}
        to={26}
        top={LANE.withdraw}
        live={flow === "withdraw"}
      />
      <Rail from={74} to={84} top={LANE.guard} live={flow === "pause"} />

      <SideNode
        icon={Wallet}
        label={leftActor.label}
        sub={leftActor.sub}
        value={user}
        tokenSymbol={tokenSymbol}
        side="l"
        active={
          flow === "deposit" || flow === "blocked" || flow === "withdraw"
        }
      />
      <ContractFrame
        layer={layer}
        paused={paused}
        flow={flow}
        vault={vault}
        contractName={contractName}
        addressHint={addressHint}
        tokenSymbol={tokenSymbol}
        layers={layers}
      />
      <SideNode
        icon={ShieldCheck}
        label={rightActor.label}
        sub={rightActor.sub}
        tokenSymbol={tokenSymbol}
        side="r"
        active={flow === "pause" || flow === "withdraw"}
      />

      <Flows flow={flow} k={`${step}`} />

      <AnimatePresence mode="wait">
        {label && label.text ? (
          <motion.span
            key={step}
            className={cn(
              "absolute z-30 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border bg-background/90 px-3 py-1 font-mono text-[10px] sm:text-[11px]",
              flow === "blocked" ? "text-warning" : "text-foreground",
            )}
            style={{ top: `${label.top}%`, left: `${label.left}%` }}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.5, delay: 0.5, ease: EASE }}
          >
            {label.text}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
