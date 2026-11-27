"use client";

/**
 * Dual-pane convert: paste Solidity → analyze → same-source retarget → /deploy.
 */
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRightLeft,
  Check,
  Copy,
  Loader2,
  Rocket,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

import { CodeBlock } from "@/components/app/code-block";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  analyzeConvert,
  convertContract,
  isConvertApiError,
} from "@/lib/client/convert-api";
import { saveDeployDraft } from "@/lib/client/deploy-draft";
import {
  getConversionTargetChains,
  getSupportedChains,
} from "@/lib/chains";
import { cn } from "@/lib/utils";

type Phase = "idle" | "analyzing" | "converting" | "done";

function shortenError(message: string): string {
  const trimmed = message.trim();
  if (trimmed.length <= 120) return trimmed;
  return `${trimmed.slice(0, 117)}…`;
}

export function ConvertPanel() {
  const router = useRouter();
  const sourceOptions = useMemo(
    () => getSupportedChains().filter((c) => c.isTestnet),
    [],
  );
  const defaultFrom = sourceOptions[0]?.id ?? 43_113;

  const [fromChainId, setFromChainId] = useState(String(defaultFrom));
  const [toChainId, setToChainId] = useState(() => {
    const targets = getConversionTargetChains(defaultFrom);
    return String(targets[0]?.id ?? "");
  });
  const [source, setSource] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [output, setOutput] = useState<string | null>(null);
  const [contractName, setContractName] = useState<string | null>(null);
  const [outputChainId, setOutputChainId] = useState<number | null>(null);
  const [outputSummary, setOutputSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  const fromId = Number(fromChainId);
  const targets = useMemo(
    () => getConversionTargetChains(Number.isFinite(fromId) ? fromId : undefined),
    [fromId],
  );

  const toId = Number(toChainId);
  const toChain = targets.find((c) => c.id === toId);
  const fromChain = sourceOptions.find((c) => c.id === fromId);
  const busy = phase === "analyzing" || phase === "converting" || isPending;

  function resetResult() {
    setErrors([]);
    setWarnings([]);
    setOutput(null);
    setContractName(null);
    setOutputChainId(null);
    setOutputSummary(null);
    setPhase("idle");
  }

  function handleFromChange(value: string) {
    setFromChainId(value);
    const nextTargets = getConversionTargetChains(Number(value));
    const stillValid = nextTargets.some((c) => String(c.id) === toChainId);
    if (!stillValid) {
      setToChainId(String(nextTargets[0]?.id ?? ""));
    }
    resetResult();
  }

  function handleToChange(value: string) {
    setToChainId(value);
    resetResult();
  }

  async function handleConvert() {
    if (busy) return;
    setErrors([]);
    setWarnings([]);
    setOutput(null);
    setCopied(false);

    if (!source.trim()) {
      setErrors(["Paste a Solidity contract to convert."]);
      setPhase("idle");
      return;
    }
    if (!Number.isFinite(toId) || !toChain) {
      setErrors(["Choose a supported target chain."]);
      setPhase("idle");
      return;
    }
    if (fromId === toId) {
      setErrors(["Choose a different target chain than the source."]);
      setPhase("idle");
      return;
    }

    setPhase("analyzing");
    try {
      const analysis = await analyzeConvert({
        source,
        sourceChainId: fromId,
      });

      if (!analysis.success) {
        setErrors([shortenError(analysis.message)]);
        setPhase("idle");
        return;
      }

      if (!analysis.valid || !analysis.contractName) {
        const list =
          analysis.errors.length > 0
            ? analysis.errors.map(shortenError)
            : ["Contract failed validation."];
        setErrors(list.slice(0, 6));
        setPhase("idle");
        return;
      }

      setPhase("converting");
      const result = await convertContract({
        source: analysis.normalizedSource,
        contractName: analysis.contractName,
        targetChainId: toId,
        sourceChainId: fromId,
      });

      if (!result.success || isConvertApiError(result)) {
        const err = result as { message: string; errors?: string[] };
        const list =
          err.errors && err.errors.length > 0
            ? err.errors.map(shortenError)
            : [shortenError(err.message)];
        setErrors(list.slice(0, 6));
        setPhase("idle");
        return;
      }

      setContractName(result.draft.contractName);
      setOutput(result.draft.contractSource);
      setOutputChainId(result.draft.chainId);
      setOutputSummary(result.draft.summary);
      setWarnings(result.warnings ?? []);
      setPhase("done");
      toast.success(`Retargeted to ${result.targetChain.name}`, {
        description: "Same Solidity — ready to copy or deploy.",
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setErrors([
        err instanceof Error
          ? shortenError(err.message)
          : "Conversion failed unexpectedly.",
      ]);
      setPhase("idle");
    }
  }

  function handleCopy() {
    if (!output) return;
    void navigator.clipboard?.writeText(output).then(() => {
      setCopied(true);
      toast.message("Copied converted Solidity");
      setTimeout(() => setCopied(false), 1500);
    });
  }

  function handleDeploy() {
    if (!output || !contractName || outputChainId === null) return;
    saveDeployDraft({
      contractSource: output,
      contractName,
      chainId: outputChainId,
      ...(outputSummary ? { summary: outputSummary } : {}),
      conversionLocked: true,
    });
    startTransition(() => {
      router.push("/deploy");
    });
  }

  const statusLabel =
    phase === "analyzing"
      ? "Analyzing contract…"
      : phase === "converting"
        ? `Compiling for ${toChain?.name ?? "target"}…`
        : phase === "done"
          ? "Conversion ready"
          : null;

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6 md:p-11">
      <PageHeader
        eyebrow="Multi-chain"
        title="Convert to another chain"
        description="Paste Solidity, pick a supported from → to pair. We retarget the same source — no AI rewrite — then hand off to gated deploy."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="convert-from">From</Label>
          <Select value={fromChainId} onValueChange={handleFromChange}>
            <SelectTrigger id="convert-from" className="w-full glass">
              <SelectValue placeholder="Source chain" />
            </SelectTrigger>
            <SelectContent>
              {sourceOptions.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="convert-to">To</Label>
          <Select value={toChainId} onValueChange={handleToChange}>
            <SelectTrigger id="convert-to" className="w-full glass">
              <SelectValue placeholder="Target chain" />
            </SelectTrigger>
            <SelectContent>
              {targets.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: paste */}
        <section className="flex min-h-[28rem] flex-col rounded-2xl border glass p-5 shadow-soft sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Source contract
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {fromChain?.name ?? "Source"} · paste Solidity
              </p>
            </div>
            <span className="font-mono text-[10px] text-muted-foreground">
              .sol
            </span>
          </div>
          <textarea
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              if (errors.length || output) resetResult();
            }}
            disabled={busy}
            spellCheck={false}
            placeholder={`// Paste your contract here\npragma solidity ^0.8.24;\n\ncontract MyContract is Ownable, Pausable, ReentrancyGuard {\n  …\n}`}
            className="min-h-0 flex-1 resize-none rounded-xl border border-input bg-ink/80 px-4 py-3 font-mono text-[12.5px] leading-relaxed text-ink-foreground outline-none ring-ring placeholder:text-ink-muted/50 focus:ring-2 disabled:opacity-60"
          />
        </section>

        {/* Right: output */}
        <section className="relative flex min-h-[28rem] flex-col overflow-hidden rounded-2xl border glass p-5 shadow-soft sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Converted output
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {toChain?.name ?? "Target"} · same Solidity, new chain
              </p>
            </div>
            {output ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopy}
                  className="h-8"
                >
                  {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            ) : null}
          </div>

          <div className="relative min-h-0 flex-1">
            <AnimatePresence mode="wait">
              {busy ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 flex flex-col items-center justify-center gap-5 rounded-xl bg-ink/40"
                >
                  <div className="relative grid size-14 place-items-center">
                    <span className="absolute inset-0 animate-pulse rounded-full bg-primary/15" />
                    <Loader2 className="size-6 animate-spin text-primary" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium text-foreground">
                      {statusLabel}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Deterministic retarget — source bytes unchanged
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
                </motion.div>
              ) : output ? (
                <motion.div
                  key="output"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35 }}
                  className="h-full overflow-y-auto"
                >
                  <CodeBlock
                    code={output}
                    filename={`${contractName ?? "Contract"}.sol`}
                    collapsedLines={18}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex h-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border/80 px-6 text-center"
                >
                  <ArrowRightLeft className="size-5 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    Converted Solidity appears here after a successful run.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
      </div>

      {errors.length > 0 ? (
        <div
          role="alert"
          className="animate-fade-up rounded-2xl border border-destructive/35 bg-destructive/10 px-5 py-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div className="min-w-0 space-y-1.5">
              <p className="text-sm font-medium text-destructive">
                Cannot convert yet
              </p>
              <ul className="space-y-1">
                {errors.map((e) => (
                  <li
                    key={e}
                    className="text-sm leading-snug text-destructive/90"
                  >
                    {e}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : null}

      {warnings.length > 0 && phase === "done" ? (
        <ul className="space-y-1 px-1 text-xs text-muted-foreground">
          {warnings.slice(0, 4).map((w) => (
            <li key={w}>· {shortenError(w)}</li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          size="lg"
          disabled={busy || !source.trim() || !toChainId}
          onClick={() => void handleConvert()}
          className={cn("shadow-button", busy && "pointer-events-none")}
        >
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {phase === "analyzing" ? "Analyzing…" : "Converting…"}
            </>
          ) : (
            <>
              <ArrowRightLeft className="size-4" />
              Convert
            </>
          )}
        </Button>

        <Button
          type="button"
          size="lg"
          variant="outline"
          disabled={!output || busy || isPending}
          onClick={handleDeploy}
          className="shadow-soft"
        >
          <Rocket className="size-4" />
          Deploy
        </Button>

        {phase === "done" && toChain ? (
          <p className="text-xs text-muted-foreground">
            Ready for {toChain.name}
            {contractName ? (
              <>
                {" · "}
                <span className="font-mono text-foreground">{contractName}</span>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  );
}
