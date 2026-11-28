"use client";

/**
 * Pre-deploy review: plain-English summary + immutability acknowledgment.
 */
import Link from "next/link";
import { motion } from "framer-motion";
import { Lock, Rocket, Workflow } from "lucide-react";

import type { DeployReviewSnapshot } from "@/lib/deploy/types";
import type { ConstructorInput } from "@/lib/pipeline/types";
import { cn } from "@/lib/utils";

type DeployReviewCardProps = {
  review: DeployReviewSnapshot;
  constructorInputs: readonly ConstructorInput[];
  constructorValues: readonly string[];
  behaviorNotes: string[];
  immutableAck: boolean;
  onImmutableAckChange: (value: boolean) => void;
  disabled?: boolean;
  /** Link to the animated walkthrough (draft mode on /simulate). */
  simulationHref?: string;
};

export function DeployReviewCard({
  review,
  constructorInputs,
  constructorValues,
  behaviorNotes,
  immutableAck,
  onImmutableAckChange,
  disabled,
  simulationHref,
}: DeployReviewCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="glass overflow-hidden rounded-2xl border shadow-soft"
    >
      <div className="flex items-center gap-2.5 border-b border-border/60 px-5 py-4">
        <span className="grid size-9 place-items-center rounded-full border border-primary/30 bg-primary/10 text-primary">
          <Rocket className="size-4" />
        </span>
        <div>
          <h3 className="text-sm font-medium text-foreground">
            Review before deploy
          </h3>
          <p className="text-xs text-muted-foreground">
            Confirm details — then open your wallet
          </p>
        </div>
      </div>

      <dl className="grid gap-0 sm:grid-cols-2">
        <ReviewField label="Contract" value={review.contractName} mono />
        <ReviewField
          label="Network"
          value={`${review.networkName} · ${review.chainId}`}
        />
        <ReviewField
          label="Owner after deploy"
          value={review.ownerAddress}
          mono
          className="sm:col-span-2"
        />
        <div className="border-b border-border/40 px-5 py-3.5 sm:col-span-2">
          <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            What it does
          </dt>
          <dd className="mt-1 text-sm leading-6 text-foreground">
            {review.summary}
          </dd>
        </div>
        {behaviorNotes.length > 0 ? (
          <div className="border-b border-border/40 px-5 py-3.5 sm:col-span-2">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Key behavior
            </dt>
            <dd className="mt-1.5">
              <ul className="space-y-1.5 text-sm text-foreground">
                {behaviorNotes.map((note) => (
                  <li key={note} className="flex gap-2">
                    <span className="mt-2 size-1 shrink-0 rounded-full bg-primary" />
                    <span className="leading-6">{note}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ) : null}
        {constructorInputs.length > 0 ? (
          <div className="border-b border-border/40 px-5 py-3.5 sm:col-span-2">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Constructor parameters
            </dt>
            <dd className="mt-2 space-y-1.5 font-mono text-xs text-foreground">
              {constructorInputs.map((input, index) => (
                <p
                  key={`${input.name}-${index}`}
                  className="rounded-lg border border-border/50 bg-background/40 px-3 py-2"
                >
                  {input.name || `arg${index}`} ({input.type}) ={" "}
                  <span className="text-primary">
                    {constructorValues[index]?.trim() || "—"}
                  </span>
                </p>
              ))}
            </dd>
          </div>
        ) : null}
        <ReviewField
          label="Estimated gas fee"
          value={review.estimatedGasFeeLabel ?? "Pending gas estimate…"}
          mono
          className="sm:col-span-2 sm:border-b-0"
        />
      </dl>

      {simulationHref ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-5 py-3.5">
          <p className="text-sm text-muted-foreground">
            Animated walkthrough for this contract’s logic (separate from the
            gas dry-run above).
          </p>
          <Link
            href={simulationHref}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
          >
            <Workflow className="size-3.5" />
            Open full simulation
          </Link>
        </div>
      ) : null}

      <label
        className={cn(
          "flex cursor-pointer items-start gap-3 border-t border-border/60 px-5 py-4 text-sm leading-6 text-foreground transition-colors",
          immutableAck
            ? "bg-primary/5"
            : "bg-amber-500/5 hover:bg-amber-500/10",
          disabled && "pointer-events-none opacity-60",
        )}
      >
        <input
          type="checkbox"
          checked={immutableAck}
          disabled={disabled}
          onChange={(event) => onImmutableAckChange(event.target.checked)}
          className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-primary"
        />
        <span className="flex gap-2">
          <Lock className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <span>
            I understand this contract will be immutable once deployed. I cannot
            upgrade or undo the bytecode on-chain.
          </span>
        </span>
      </label>
    </motion.div>
  );
}

function ReviewField({
  label,
  value,
  mono,
  className,
}: {
  label: string;
  value: string;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-b border-border/40 px-5 py-3.5 sm:border-r sm:odd:[&:not(:last-child)]:border-b",
        className,
      )}
    >
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd
        className={cn(
          "mt-1 break-all text-sm text-foreground",
          mono && "font-mono text-xs",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/** Default behavior bullets aligned with ChainPilot contract rules. */
export function defaultBehaviorNotes(
  requiresConstructorArgs: boolean,
): string[] {
  const notes = [
    "Deployer wallet becomes Ownable owner (msg.sender).",
    "Includes Pausable + ReentrancyGuard; pause blocks new deposits only.",
    "No selfdestruct / delegatecall patterns allowed by the compile pipeline.",
  ];
  if (requiresConstructorArgs) {
    notes.push(
      "Constructor arguments are encoded into the creation transaction.",
    );
  } else {
    notes.push("Zero constructor arguments — deploy data is bytecode only.");
  }
  return notes;
}
