"use client";

/**
 * Phase 5 deploy wizard.
 * Sub-phase C: preflight gates — wallet / chain / mainnet / simulate /
 * balance / review+immutable ack. Deploy button only when every gate passes.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Abi, Address, Hex } from "viem";
import {
  useAccount,
  useBalance,
  useChainId,
  useDeployContract,
  usePublicClient,
  useSwitchChain,
  useWaitForTransactionReceipt,
} from "wagmi";

import { DeployCompileStatus } from "@/components/deploy-compile-status";
import { DeployFlowStepper } from "@/components/deploy-flow-stepper";
import { DeployGateList } from "@/components/deploy-gate-list";
import {
  defaultBehaviorNotes,
  DeployReviewCard,
} from "@/components/deploy-review-card";
import { DeploySuccessCard } from "@/components/deploy-success-card";
import { NetworkSwitcher } from "@/components/network-switcher";
import {
  isCompileError,
  isCompileSuccess,
  postCompile,
} from "@/lib/client/compile-api";
import {
  loadDeployDraft,
  saveDeployDraft,
  savePendingCompileError,
  type DeployDraft,
} from "@/lib/client/deploy-draft";
import { postDeployment } from "@/lib/client/deployments-api";
import type { DeploymentRecord } from "@/lib/deployments/types";
import {
  formatSupportedChainsList,
  getSupportedChain,
  isSupportedChain,
} from "@/lib/chains";
import {
  artifactsMatchInputs,
  compileInputsFingerprint,
  toDeployArtifacts,
} from "@/lib/deploy/artifacts";
import {
  classifyWalletDeployError,
  DEPLOY_STEP_LOADING_COPY,
  messageForDeployError,
} from "@/lib/deploy/error-copy";
import {
  allGatesPass,
  evaluateDeployGates,
  parseConstructorArgs,
  simulateContractDeploy,
  type SimulationOutcome,
} from "@/lib/deploy/preflight";
import type {
  DeployArtifacts,
  DeployFlowError,
  DeployFlowStep,
  DeployReviewSnapshot,
} from "@/lib/deploy/types";
import { hasCompileArtifacts, isDeployButtonStep } from "@/lib/deploy/types";
import { verifyDeployedContract } from "@/lib/deploy/verify-deployment";
import { useMainnetRiskAck } from "@/lib/use-mainnet-risk-ack";

function explorerTxUrl(chainId: number, hash: string): string | null {
  const chain = getSupportedChain(chainId);
  if (!chain) {
    return null;
  }
  return `${chain.explorer.url}/tx/${hash}`;
}

type SimulationState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "ok"; estimatedFeeWei: bigint; estimatedFeeLabel: string; gas: bigint }
  | { status: "fail"; message: string }
  | { status: "skipped"; message: string };

export function DeployPanel() {
  const { address, isConnected } = useAccount();
  const walletChainId = useChainId();
  const publicClient = usePublicClient({ chainId: walletChainId });
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const { mainnetRiskAcknowledged, hydrated } = useMainnetRiskAck();
  const {
    deployContract,
    data: deployTxHash,
    error: deployError,
    isPending: isDeploying,
    reset: resetDeploy,
  } = useDeployContract();

  const [step, setStep] = useState<DeployFlowStep>("draft");
  const [flowError, setFlowError] = useState<DeployFlowError | null>(null);

  const [draft, setDraft] = useState<DeployDraft | null>(null);
  const [hydratedDraft, setHydratedDraft] = useState(false);
  const [source, setSource] = useState("");
  const [contractName, setContractName] = useState("");
  const [targetChainId, setTargetChainId] = useState<number>(43_113);
  const [constructorArgs, setConstructorArgs] = useState<string[]>([]);
  const [immutableAck, setImmutableAck] = useState(false);

  const [artifacts, setArtifacts] = useState<DeployArtifacts | null>(null);
  const [artifactsFingerprint, setArtifactsFingerprint] = useState<
    string | null
  >(null);
  const [simulation, setSimulation] = useState<SimulationState>({
    status: "idle",
  });
  const [verifiedRecord, setVerifiedRecord] =
    useState<DeploymentRecord | null>(null);
  const [verifiedOwner, setVerifiedOwner] = useState<string | null>(null);

  const compileAbortRef = useRef<AbortController | null>(null);
  const simulateGenRef = useRef(0);
  const verifyGenRef = useRef(0);
  /** Prevents remount / Strict Mode from re-saving the same confirmed tx. */
  const handledTxHashRef = useRef<string | null>(null);

  const {
    data: receipt,
    isLoading: isConfirming,
    isSuccess: isConfirmed,
    error: receiptError,
  } = useWaitForTransactionReceipt({
    hash: deployTxHash,
  });

  const {
    data: balance,
    isLoading: balanceLoading,
  } = useBalance({
    address,
    chainId: targetChainId,
    query: {
      enabled: Boolean(address) && isSupportedChain(targetChainId),
    },
  });

  useEffect(() => {
    const loaded = loadDeployDraft();
    setDraft(loaded);
    if (loaded) {
      setSource(loaded.contractSource);
      setContractName(loaded.contractName);
      setTargetChainId(loaded.chainId);
    }
    setStep("draft");
    setHydratedDraft(true);

    return () => {
      compileAbortRef.current?.abort();
    };
  }, []);

  const targetChain = getSupportedChain(targetChainId);
  const conversionLocked = draft?.conversionLocked === true;
  const inputSnapshot = useMemo(
    () => ({
      source,
      contractName,
      chainId: targetChainId,
    }),
    [source, contractName, targetChainId],
  );

  const artifactsCurrent = artifactsMatchInputs(
    artifacts,
    artifactsFingerprint,
    inputSnapshot,
  );

  const onCorrectChain =
    isConnected &&
    isSupportedChain(walletChainId) &&
    walletChainId === targetChainId;

  const constructorInputs = artifacts?.deployHints.constructorInputs ?? [];
  const needsConstructorArgs =
    artifacts?.deployHints.requiresConstructorArgs ?? false;

  const constructorParsed = useMemo(
    () => parseConstructorArgs(constructorInputs, constructorArgs),
    [constructorInputs, constructorArgs],
  );

  useEffect(() => {
    if (!artifacts) {
      return;
    }
    setConstructorArgs(artifacts.deployHints.constructorInputs.map(() => ""));
    setImmutableAck(false);
    setSimulation({ status: "idle" });
  }, [artifacts]);

  const gates = useMemo(
    () =>
      evaluateDeployGates({
        isConnected,
        walletAddress: address,
        walletChainId,
        targetChainId,
        mainnetRiskAcknowledged: hydrated ? mainnetRiskAcknowledged : false,
        immutableAck,
        constructorParsed,
        simulation,
        balanceWei: balance?.value,
        balanceLoading,
      }),
    [
      isConnected,
      address,
      walletChainId,
      targetChainId,
      hydrated,
      mainnetRiskAcknowledged,
      immutableAck,
      constructorParsed,
      simulation,
      balance?.value,
      balanceLoading,
    ],
  );

  const canOpenWallet = allGatesPass(gates);

  // Advance step machine for gating / ready (without clobbering deploy phases).
  useEffect(() => {
    if (!artifactsCurrent || !artifacts) {
      return;
    }
    if (
      step === "deploying" ||
      step === "confirming" ||
      step === "verifying" ||
      step === "success" ||
      step === "compiling" ||
      step === "failed"
    ) {
      return;
    }
    if (canOpenWallet) {
      if (step !== "ready") {
        setStep("ready");
      }
      return;
    }
    if (step !== "gating" && step !== "compiled") {
      setStep("gating");
      return;
    }
    if (step === "compiled") {
      setStep("gating");
    }
  }, [artifactsCurrent, artifacts, canOpenWallet, step]);

  // Run / re-run simulation when prerequisites are met.
  useEffect(() => {
    if (!artifactsCurrent || !artifacts) {
      setSimulation({ status: "idle" });
      return;
    }
    if (!isConnected || !address) {
      setSimulation({
        status: "skipped",
        message: "Connect a wallet to simulate deployment.",
      });
      return;
    }
    if (!onCorrectChain) {
      setSimulation({
        status: "skipped",
        message: `Switch to ${targetChain?.name ?? `chain ${targetChainId}`} to simulate.`,
      });
      return;
    }
    if (!constructorParsed.ok) {
      setSimulation({
        status: "skipped",
        message: constructorParsed.message,
      });
      return;
    }
    if (!publicClient) {
      setSimulation({
        status: "skipped",
        message: "RPC client not ready yet.",
      });
      return;
    }

    const gen = ++simulateGenRef.current;
    setSimulation({ status: "running" });

    void (async () => {
      const outcome: SimulationOutcome = await simulateContractDeploy({
        publicClient,
        account: address,
        artifacts,
        args: constructorParsed.args,
      });
      if (simulateGenRef.current !== gen) {
        return;
      }
      if (outcome.status === "ok") {
        setSimulation({
          status: "ok",
          gas: outcome.gas,
          estimatedFeeWei: outcome.estimatedFeeWei,
          estimatedFeeLabel: outcome.estimatedFeeLabel,
        });
      } else {
        setSimulation({ status: "fail", message: outcome.message });
      }
    })();
  }, [
    artifacts,
    artifactsCurrent,
    isConnected,
    address,
    onCorrectChain,
    targetChain,
    targetChainId,
    constructorParsed,
    publicClient,
  ]);

  const persistDraftEdits = useCallback(
    (next: { source: string; contractName: string; chainId: number }) => {
      const saved = saveDeployDraft({
        contractSource: next.source,
        contractName: next.contractName.trim() || contractName,
        chainId: next.chainId,
        summary: draft?.summary,
        sessionId: draft?.sessionId,
        originalDeploymentId: draft?.originalDeploymentId,
        conversionLocked: draft?.conversionLocked,
      });
      setDraft(saved);
    },
    [
      draft?.summary,
      draft?.sessionId,
      draft?.originalDeploymentId,
      draft?.conversionLocked,
      contractName,
    ],
  );

  const invalidateCompile = useCallback(() => {
    compileAbortRef.current?.abort();
    compileAbortRef.current = null;
    simulateGenRef.current += 1;
    verifyGenRef.current += 1;
    setArtifacts(null);
    setArtifactsFingerprint(null);
    setSimulation({ status: "idle" });
    setImmutableAck(false);
    setVerifiedRecord(null);
    setVerifiedOwner(null);
    handledTxHashRef.current = null;
    setFlowError(null);
    resetDeploy();
    setStep("draft");
  }, [resetDeploy]);

  const onDraftFieldChange = useCallback(
    (patch: Partial<{ source: string; contractName: string; chainId: number }>) => {
      // Conversion drafts keep source + target chain fixed (deterministic, no AI).
      if (conversionLocked) {
        if (patch.chainId !== undefined && patch.chainId !== targetChainId) {
          return;
        }
        if (patch.source !== undefined && patch.source !== source) {
          return;
        }
        if (
          patch.contractName !== undefined &&
          patch.contractName !== contractName
        ) {
          return;
        }
      }

      const next = {
        source: patch.source ?? source,
        contractName: patch.contractName ?? contractName,
        chainId: patch.chainId ?? targetChainId,
      };
      if (patch.source !== undefined) setSource(patch.source);
      if (patch.contractName !== undefined) setContractName(patch.contractName);
      if (patch.chainId !== undefined) setTargetChainId(patch.chainId);

      if (artifacts || step === "compiling" || step === "failed") {
        invalidateCompile();
      }
      persistDraftEdits(next);
    },
    [
      conversionLocked,
      source,
      contractName,
      targetChainId,
      artifacts,
      step,
      invalidateCompile,
      persistDraftEdits,
    ],
  );

  useEffect(() => {
    if (isDeploying) {
      setStep("deploying");
      setVerifiedRecord(null);
      setVerifiedOwner(null);
      return;
    }
    if (deployTxHash && isConfirming) {
      setStep("confirming");
    }
  }, [isDeploying, deployTxHash, isConfirming]);

  // Map wallet rejection / send failures.
  useEffect(() => {
    if (!deployError) {
      return;
    }
    const classified = classifyWalletDeployError(deployError);
    setFlowError(classified);
    setStep("failed");
  }, [deployError]);

  useEffect(() => {
    if (receiptError) {
      setFlowError(classifyWalletDeployError(receiptError));
      setStep("failed");
    }
  }, [receiptError]);

  // Post-deploy: receipt → getCode → owner() → POST /api/deployments.
  // Success UI only after the DB write succeeds.
  // Wagmi keeps the last confirmed tx across /deploy remounts (e.g. visit
  // /chat then return). Guard + resetDeploy + idempotent API prevent a false
  // DB_ERROR from re-POSTing the same contract.
  useEffect(() => {
    if (!isConfirmed || !receipt || !deployTxHash) {
      return;
    }
    if (handledTxHashRef.current === deployTxHash.toLowerCase()) {
      return;
    }
    if (!artifacts || !artifactsCurrent || !address) {
      return;
    }
    if (!publicClient) {
      setStep("failed");
      setFlowError({
        code: "INTERNAL_ERROR",
        message: "RPC client unavailable for post-deploy verification.",
      });
      return;
    }

    const gen = ++verifyGenRef.current;
    setStep("verifying");
    setFlowError(null);

    void (async () => {
      const result = await verifyDeployedContract({
        publicClient,
        receipt,
        artifacts,
        expectedOwner: address,
        txHash: deployTxHash,
      });

      if (verifyGenRef.current !== gen) {
        return;
      }

      if (!result.ok) {
        setStep("failed");
        setFlowError({
          code: result.code,
          message: result.message,
        });
        setVerifiedRecord(null);
        setVerifiedOwner(null);
        return;
      }

      const saved = await postDeployment({
        walletAddress: result.owner,
        contractAddress: result.address,
        contractName: artifacts.contractName,
        chainId: artifacts.chainId,
        txHash: result.txHash,
        abi: artifacts.abi,
        bytecode: artifacts.bytecode,
        // Persist exact editor source for deterministic cross-chain conversion.
        ...(source.trim() ? { source } : {}),
        ...(draft?.summary?.trim()
          ? { summary: draft.summary.trim() }
          : {}),
        ...(draft?.originalDeploymentId
          ? { originalDeploymentId: draft.originalDeploymentId }
          : {}),
        deployedAt: Date.now(),
      });

      if (verifyGenRef.current !== gen) {
        return;
      }

      if (!saved.success) {
        setStep("failed");
        setFlowError({
          code: "DB_ERROR",
          message: saved.message,
          causeCode: saved.code,
        });
        setVerifiedRecord(null);
        setVerifiedOwner(null);
        return;
      }

      handledTxHashRef.current = deployTxHash.toLowerCase();
      setVerifiedRecord(saved.deployment);
      setVerifiedOwner(result.owner);
      setStep("success");
      // Clear wagmi deploy hash so leaving /deploy and returning does not
      // re-trigger verify + POST for the same receipt.
      resetDeploy();
    })();
  }, [
    isConfirmed,
    receipt,
    deployTxHash,
    artifacts,
    artifactsCurrent,
    address,
    publicClient,
    source,
    draft?.summary,
    draft?.originalDeploymentId,
    resetDeploy,
  ]);
  const handleCompile = useCallback(async () => {
    compileAbortRef.current?.abort();
    const controller = new AbortController();
    compileAbortRef.current = controller;

    setFlowError(null);
    setArtifacts(null);
    setArtifactsFingerprint(null);
    setSimulation({ status: "idle" });
    setImmutableAck(false);
    setVerifiedRecord(null);
    setVerifiedOwner(null);
    resetDeploy();
    setStep("compiling");

    const name = contractName.trim();
    if (!name) {
      setStep("failed");
      setFlowError({
        code: "COMPILE_FAILED",
        message: "Contract name is required before compile.",
        causeCode: "INVALID_BODY",
      });
      return;
    }

    if (!targetChain) {
      setStep("failed");
      setFlowError({
        code: "UNSUPPORTED_CHAIN",
        message: `Unsupported chain. Supported: ${formatSupportedChainsList()}.`,
      });
      return;
    }

    if (!source.trim()) {
      setStep("failed");
      setFlowError({
        code: "COMPILE_FAILED",
        message: "Solidity source is empty.",
        causeCode: "INVALID_BODY",
      });
      return;
    }

    const fingerprint = compileInputsFingerprint({
      source,
      contractName: name,
      chainId: targetChainId,
    });

    console.info("[deploy] compile", {
      contractName: name,
      chainId: targetChainId,
      chainName: targetChain.name,
      sourceLength: source.length,
      conversionLocked: draft?.conversionLocked === true,
      originalDeploymentId: draft?.originalDeploymentId ?? null,
    });

    try {
      const result = await postCompile(
        {
          source,
          contractName: name,
          chainId: targetChainId,
        },
        { signal: controller.signal },
      );

      if (controller.signal.aborted) {
        return;
      }

      if (isCompileSuccess(result)) {
        const nextArtifacts = toDeployArtifacts(result);
        setArtifacts(nextArtifacts);
        setArtifactsFingerprint(fingerprint);
        setStep("gating");
        persistDraftEdits({
          source,
          contractName: name,
          chainId: targetChainId,
        });
        return;
      }

      if (isCompileError(result)) {
        setStep("failed");
        setFlowError({
          code: "COMPILE_FAILED",
          message: result.message,
          details: result.details,
          causeCode: result.code,
        });
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setStep("failed");
      setFlowError({
        code: "COMPILE_FAILED",
        message:
          error instanceof Error ? error.message : "Compile request failed.",
        causeCode: "INTERNAL_ERROR",
      });
    } finally {
      if (compileAbortRef.current === controller) {
        compileAbortRef.current = null;
      }
    }
  }, [
    source,
    contractName,
    targetChainId,
    targetChain,
    draft?.conversionLocked,
    draft?.originalDeploymentId,
    resetDeploy,
    persistDraftEdits,
  ]);

  const handleDeploy = useCallback(() => {
    // Impossible to bypass from UI: re-check every gate.
    if (!artifacts || !artifactsCurrent || !canOpenWallet) {
      setFlowError({
        code: "INTERNAL_ERROR",
        message:
          "Safety gates are not all passing. Deploy is blocked until every check is green.",
      });
      return;
    }
    if (!constructorParsed.ok) {
      setFlowError({
        code: "MISSING_CONSTRUCTOR_ARGS",
        message: constructorParsed.message,
      });
      return;
    }

    setFlowError(null);
    handledTxHashRef.current = null;
    setVerifiedRecord(null);
    setVerifiedOwner(null);
    setStep("deploying");

    deployContract({
      abi: artifacts.abi as Abi,
      bytecode: artifacts.bytecode as Hex,
      args: constructorParsed.args,
      chainId: artifacts.chainId,
    });
  }, [
    artifacts,
    artifactsCurrent,
    canOpenWallet,
    constructorParsed,
    deployContract,
  ]);

  const handleFixInChat = () => {
    if (!flowError || flowError.code !== "COMPILE_FAILED") {
      return;
    }
    savePendingCompileError({
      code: flowError.causeCode ?? flowError.code,
      message: flowError.message,
      details: flowError.details,
    });
  };

  const review: DeployReviewSnapshot | null = useMemo(() => {
    if (!artifacts || !artifactsCurrent) {
      return null;
    }
    const chain = getSupportedChain(artifacts.chainId);
    return {
      contractName: artifacts.contractName,
      chainId: artifacts.chainId,
      networkName: chain?.name ?? `Chain ${artifacts.chainId}`,
      ownerAddress: address ?? "(connect wallet)",
      summary:
        draft?.summary?.trim() ||
        `${artifacts.contractName} — Ownable / Pausable / ReentrancyGuard contract generated for ChainPilot.`,
      estimatedGasFeeWei:
        simulation.status === "ok"
          ? simulation.estimatedFeeWei.toString()
          : undefined,
      estimatedGasFeeLabel:
        simulation.status === "ok" ? simulation.estimatedFeeLabel : undefined,
    };
  }, [artifacts, artifactsCurrent, address, draft?.summary, simulation]);

  if (!hydratedDraft) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading draft…</p>
    );
  }

  const compiling = step === "compiling";
  const showPostCompile = Boolean(
    artifactsCurrent &&
      artifacts &&
      (hasCompileArtifacts(step) || step === "failed"),
  );

  const showDeployButton =
    showPostCompile &&
    isDeployButtonStep(step) &&
    canOpenWallet &&
    step !== "deploying" &&
    step !== "confirming" &&
    step !== "verifying" &&
    step !== "success";

  const loadingLabel =
    step === "compiling"
      ? DEPLOY_STEP_LOADING_COPY.compiling
      : simulation.status === "running"
        ? DEPLOY_STEP_LOADING_COPY.simulating
        : step === "deploying"
          ? DEPLOY_STEP_LOADING_COPY.deploying
          : step === "confirming"
            ? DEPLOY_STEP_LOADING_COPY.confirming
            : step === "verifying"
              ? DEPLOY_STEP_LOADING_COPY.verifying
              : null;

  return (
    <div className="flex flex-col gap-8">
      <DeployFlowStepper step={step} />

      {!draft && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
          No draft from chat yet. Generate one on{" "}
          <Link
            href="/chat"
            className="font-medium underline underline-offset-2"
          >
            /chat
          </Link>
          , or paste Solidity below.
        </div>
      )}

      {draft?.summary && !conversionLocked ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Draft from chat: {draft.summary}
        </p>
      ) : null}

      {conversionLocked ? (
        <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-sm text-sky-950 dark:text-sky-100">
          <p className="font-medium">Deploy to another chain</p>
          <p className="mt-1 leading-6">
            Same contract logic will be deployed on{" "}
            <span className="font-medium">
              {targetChain?.name ?? `chain ${targetChainId}`}
            </span>
            . Source is locked (no AI rewrite). You will pay gas on that chain.
          </p>
          {draft?.originalDeploymentId ? (
            <p className="mt-2 font-mono text-[11px] opacity-80">
              originalDeploymentId {draft.originalDeploymentId}
            </p>
          ) : null}
        </div>
      ) : null}

      {targetChain?.warning && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
          {targetChain.warning}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
          Contract
        </h2>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            Contract name
          </span>
          <input
            type="text"
            value={contractName}
            onChange={(e) =>
              onDraftFieldChange({ contractName: e.target.value })
            }
            disabled={compiling || conversionLocked}
            spellCheck={false}
            className="h-11 rounded-md border border-zinc-300 bg-white px-3 font-mono text-sm outline-none ring-zinc-400 focus:ring-2 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            Target chain ID
          </span>
          <input
            type="number"
            value={targetChainId}
            onChange={(e) =>
              onDraftFieldChange({ chainId: Number(e.target.value) })
            }
            disabled={compiling || conversionLocked}
            className="h-11 rounded-md border border-zinc-300 bg-white px-3 font-mono text-sm outline-none ring-zinc-400 focus:ring-2 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <span className="text-xs text-zinc-500">
            {targetChain
              ? targetChain.name
              : `Unsupported — ${formatSupportedChainsList()}`}
            {conversionLocked ? " · locked for conversion" : ""}
          </span>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            Solidity source
          </span>
          <textarea
            value={source}
            onChange={(e) => onDraftFieldChange({ source: e.target.value })}
            disabled={compiling || conversionLocked}
            rows={12}
            spellCheck={false}
            className="resize-y rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-xs leading-5 outline-none ring-zinc-400 focus:ring-2 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          {conversionLocked ? (
            <span className="text-xs text-zinc-500">
              Source locked — same bytes as the original deployment.
            </span>
          ) : null}
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleCompile()}
            disabled={
              compiling ||
              !source.trim() ||
              !contractName.trim() ||
              !targetChain
            }
            className="inline-flex h-11 w-fit items-center justify-center rounded-md bg-zinc-900 px-5 text-sm font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {compiling ? "Compiling…" : "Compile & Prepare Deployment"}
          </button>
          {artifacts && !artifactsCurrent && !compiling ? (
            <p className="text-xs text-amber-800 dark:text-amber-200">
              Draft changed — previous bytecode discarded. Compile again.
            </p>
          ) : null}
        </div>
      </section>

      <DeployCompileStatus
        compiling={compiling}
        artifacts={artifactsCurrent ? artifacts : null}
        error={
          flowError &&
          (flowError.code === "COMPILE_FAILED" ||
            flowError.code === "UNSUPPORTED_CHAIN")
            ? flowError
            : null
        }
        stale={Boolean(artifacts && !artifactsCurrent)}
        onFixInChat={handleFixInChat}
      />

      {flowError &&
        flowError.code !== "COMPILE_FAILED" &&
        flowError.code !== "UNSUPPORTED_CHAIN" && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200">
            <p role="alert">
              <span className="font-mono text-xs">{flowError.code}</span>
              {" — "}
              {messageForDeployError(flowError)}
            </p>
          </div>
        )}

      {loadingLabel && step !== "compiling" && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400" role="status">
          {loadingLabel}
        </p>
      )}

      {showPostCompile && artifacts && review && (
        <section className="flex flex-col gap-6 rounded-lg border border-zinc-200 bg-white px-4 py-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
            Pre-deployment gates
          </h2>

          {needsConstructorArgs && (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Constructor arguments
              </p>
              {constructorInputs.map((input, index) => (
                <label
                  key={`${input.name}-${index}`}
                  className="flex flex-col gap-1 text-sm"
                >
                  <span className="font-mono text-xs text-zinc-500">
                    {input.name || `arg${index}`} ({input.type})
                  </span>
                  <input
                    type="text"
                    value={constructorArgs[index] ?? ""}
                    onChange={(e) => {
                      const next = [...constructorArgs];
                      next[index] = e.target.value;
                      setConstructorArgs(next);
                    }}
                    className="h-10 rounded-md border border-zinc-300 bg-white px-3 font-mono text-sm outline-none focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </label>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Network
            </h3>
            <NetworkSwitcher />
          </div>

          <DeployGateList
            gates={gates}
            targetChainId={targetChainId}
            switching={isSwitching}
            onSwitchChain={
              targetChain
                ? () => switchChain?.({ chainId: targetChainId })
                : undefined
            }
          />

          <DeployReviewCard
            review={review}
            constructorInputs={constructorInputs}
            constructorValues={constructorArgs}
            behaviorNotes={defaultBehaviorNotes(needsConstructorArgs)}
            immutableAck={immutableAck}
            onImmutableAckChange={setImmutableAck}
            disabled={step === "deploying" || step === "confirming"}
          />

          {/* Deploy control is omitted entirely until every gate passes. */}
          {showDeployButton ? (
            <button
              type="button"
              onClick={handleDeploy}
              className="inline-flex h-11 w-fit items-center justify-center rounded-md bg-emerald-700 px-5 text-sm font-medium text-white hover:bg-emerald-600"
            >
              Deploy Contract
            </button>
          ) : step === "success" ? null : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Deploy Contract stays hidden until every safety check passes
              {step === "deploying" ||
              step === "confirming" ||
              step === "verifying"
                ? ` · ${loadingLabel ?? step}`
                : "."}
            </p>
          )}

          {deployTxHash && step !== "success" && (
            <p className="break-all text-sm text-zinc-700 dark:text-zinc-300">
              Tx:{" "}
              {explorerTxUrl(targetChainId, deployTxHash) ? (
                <a
                  href={explorerTxUrl(targetChainId, deployTxHash)!}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono underline underline-offset-2"
                >
                  {deployTxHash}
                </a>
              ) : (
                <span className="font-mono">{deployTxHash}</span>
              )}
            </p>
          )}

          {step === "success" && verifiedRecord && verifiedOwner ? (
            <DeploySuccessCard
              record={verifiedRecord}
              ownerAddress={verifiedOwner}
            />
          ) : null}
        </section>
      )}

      {step === "success" && verifiedRecord && verifiedOwner && !showPostCompile ? (
        <DeploySuccessCard
          record={verifiedRecord}
          ownerAddress={verifiedOwner}
        />
      ) : null}
    </div>
  );
}
