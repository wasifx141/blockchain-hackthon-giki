"use client";

/**
 * Compile-step status: loading, structured failure (+ Fix in chat), or artifact summary.
 */
import Link from "next/link";

import type { DeployArtifacts } from "@/lib/deploy/types";
import type { DeployFlowError } from "@/lib/deploy/types";
import { getSupportedChain } from "@/lib/chains";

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
      <div
        className="flex flex-col gap-2 rounded-lg border border-zinc-300 bg-zinc-100 px-4 py-3 text-sm text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        role="status"
        aria-live="polite"
      >
        <p className="font-medium">Compiling…</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Running validate → solc via{" "}
          <code className="font-mono">POST /api/compile</code>. Artifacts are
          cleared until this finishes.
        </p>
      </div>
    );
  }

  if (error && (error.code === "COMPILE_FAILED" || error.code === "UNSUPPORTED_CHAIN")) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200">
        <p role="alert">
          <span className="font-mono text-xs">
            {error.causeCode ?? error.code}
          </span>
          {" — "}
          {error.message}
        </p>
        {error.details?.slice(0, 8).map((d) => (
          <p key={d} className="break-words font-mono text-xs opacity-90">
            {d}
          </p>
        ))}
        {error.code === "COMPILE_FAILED" && onFixInChat ? (
          <Link
            href="/chat"
            onClick={onFixInChat}
            className="w-fit text-sm font-medium underline underline-offset-2"
          >
            Fix in chat
          </Link>
        ) : null}
      </div>
    );
  }

  if (!artifacts) {
    return null;
  }

  const chain = getSupportedChain(artifacts.chainId);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-zinc-800 dark:text-zinc-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-emerald-900 dark:text-emerald-100">
          Compile ready
        </p>
        {stale ? (
          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-900 dark:text-amber-100">
            Stale — recompile required
          </span>
        ) : null}
      </div>
      <dl className="grid gap-1.5 text-sm">
        <div>
          <dt className="inline font-medium">Contract: </dt>
          <dd className="inline font-mono">{artifacts.contractName}</dd>
        </div>
        <div>
          <dt className="inline font-medium">Network: </dt>
          <dd className="inline">
            {chain ? `${chain.name} ` : null}
            <span className="font-mono">(chain ID {artifacts.chainId})</span>
          </dd>
        </div>
        <div>
          <dt className="inline font-medium">Bytecode: </dt>
          <dd className="inline font-mono">
            {artifacts.deployHints.estimatedBytecodeSize} bytes ·{" "}
            {artifacts.bytecode.slice(0, 12)}…
          </dd>
        </div>
        <div>
          <dt className="inline font-medium">Compiler: </dt>
          <dd className="inline font-mono">
            {artifacts.compiler.version} / {artifacts.compiler.evmVersion} ·
            optimizer {artifacts.compiler.optimizer.enabled ? "on" : "off"} (
            {artifacts.compiler.optimizer.runs} runs)
          </dd>
        </div>
        {artifacts.deployHints.requiresConstructorArgs ? (
          <p className="text-amber-800 dark:text-amber-200">
            Constructor requires{" "}
            {artifacts.deployHints.constructorInputs.length} argument(s).
          </p>
        ) : (
          <p className="text-xs text-zinc-500">No constructor arguments.</p>
        )}
        {artifacts.deployHints.mainnetWarning ? (
          <p className="text-amber-800 dark:text-amber-200">
            {artifacts.deployHints.mainnetWarning}
          </p>
        ) : null}
      </dl>
      {artifacts.warnings.length > 0 ? (
        <ul className="list-disc pl-5 text-xs text-zinc-500">
          {artifacts.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
