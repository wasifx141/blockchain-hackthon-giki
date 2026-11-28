"use client";

/**
 * Compile-step status: loading, structured failure (+ Fix in chat), or artifact summary.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Loader2,
  MessageSquareText,
  Package,
} from "lucide-react";

import type { DeployArtifacts, DeployFlowError } from "@/lib/deploy/types";
import { getSupportedChain } from "@/lib/chains";
import { cn } from "@/lib/utils";

type DeployCompileStatusProps = {
  compiling: boolean;
  artifacts: DeployArtifacts | null;
  error: DeployFlowError | null;
  onFixInChat?: () => void;
  stale?: boolean;
};

export function DeployCompileStatus({
  compiling,
  artifacts,
  error,
  onFixInChat,
  stale,
}: DeployCompileStatusProps) {
  if (compiling) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="glass relative overflow-hidden rounded-2xl border p-6 shadow-soft"
        role="status"
        aria-live="polite"
      >
        <div className="pointer-events-none absolute inset-0 bg-hero-glow opacity-40" />
        <div className="relative flex flex-col items-center gap-4 py-6 text-center">
          <div className="relative grid size-14 place-items-center">
            <span className="absolute inset-0 animate-pulse rounded-full bg-primary/15" />
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
          <div>
            <p className="text-base font-medium text-foreground">Compiling</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              validate → solc via{" "}
              <code className="font-mono text-xs">POST /api/compile</code>
            </p>
          </div>
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="animate-blink size-1.5 rounded-full bg-primary"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>
        </div>
      </motion.div>
    );
  }

  if (
    error &&
    (error.code === "COMPILE_FAILED" || error.code === "UNSUPPORTED_CHAIN")
  ) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-3 rounded-2xl border border-destructive/35 bg-destructive/10 p-5 shadow-soft"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="min-w-0 space-y-2">
            <p role="alert" className="text-sm text-destructive">
              <span className="font-mono text-xs">
                {error.causeCode ?? error.code}
              </span>
              {" — "}
              {error.message}
            </p>
            {error.details?.slice(0, 8).map((d) => (
              <p
                key={d}
                className="break-words font-mono text-xs text-destructive/80"
              >
                {d}
              </p>
            ))}
            {error.code === "COMPILE_FAILED" && onFixInChat ? (
              <Link
                href="/chat"
                onClick={onFixInChat}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-destructive underline underline-offset-2"
              >
                <MessageSquareText className="size-3.5" />
                Fix in chat
              </Link>
            ) : null}
          </div>
        </div>
      </motion.div>
    );
  }

  if (!artifacts) {
    return null;
  }

  const chain = getSupportedChain(artifacts.chainId);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className={cn(
        "glass overflow-hidden rounded-2xl border shadow-soft",
        stale && "border-amber-500/40",
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-full border border-success/40 bg-success/10 text-success">
            <CheckCircle2 className="size-4" />
          </span>
          <div>
            <p className="text-sm font-medium text-foreground">Compile ready</p>
            <p className="text-xs text-muted-foreground">
              Artifacts locked for this draft
            </p>
          </div>
        </div>
        {stale ? (
          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-900 dark:text-amber-100">
            Stale — recompile
          </span>
        ) : null}
      </div>

      <dl className="grid gap-0 sm:grid-cols-2">
        <Stat
          icon={<Package className="size-3.5" />}
          label="Contract"
          value={artifacts.contractName}
          mono
        />
        <Stat
          label="Network"
          value={
            chain
              ? `${chain.name} · ${artifacts.chainId}`
              : `chain ${artifacts.chainId}`
          }
        />
        <Stat
          icon={<Cpu className="size-3.5" />}
          label="Bytecode"
          value={`${artifacts.deployHints.estimatedBytecodeSize} B · ${artifacts.bytecode.slice(0, 10)}…`}
          mono
        />
        <Stat
          label="Compiler"
          value={`${artifacts.compiler.version} / ${artifacts.compiler.evmVersion} · opt ${artifacts.compiler.optimizer.enabled ? "on" : "off"} (${artifacts.compiler.optimizer.runs})`}
          mono
        />
      </dl>

      <div className="space-y-2 border-t border-border/60 px-5 py-4 text-sm">
        {artifacts.deployHints.requiresConstructorArgs ? (
          <p className="text-amber-800 dark:text-amber-200">
            Constructor requires{" "}
            {artifacts.deployHints.constructorInputs.length} argument(s).
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            No constructor arguments.
          </p>
        )}
        {artifacts.deployHints.mainnetWarning ? (
          <p className="text-amber-800 dark:text-amber-200">
            {artifacts.deployHints.mainnetWarning}
          </p>
        ) : null}
        {artifacts.warnings.length > 0 ? (
          <ul className="list-disc pl-5 text-xs text-muted-foreground">
            {artifacts.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </motion.div>
  );
}

function Stat({
  label,
  value,
  mono,
  icon,
}: {
  label: string;
  value: string;
  mono?: boolean;
  icon?: ReactNode;
}) {
  return (
    <div className="border-border/40 px-5 py-3.5 sm:border-r sm:odd:border-b sm:even:border-b-0 sm:[&:nth-child(2)]:border-r-0 sm:[&:nth-child(3)]:border-b-0">
      <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </dt>
      <dd
        className={cn(
          "mt-1 text-sm text-foreground",
          mono && "font-mono text-xs leading-5",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
