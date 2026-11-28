"use client";

/**
 * Phase 5 deploy wizard.
 * Sub-phase C: preflight gates — wallet / chain / mainnet / simulate /
 * balance / review+immutable ack. Deploy button only when every gate passes.
 */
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

import { DeployPipeline } from "@/components/app/deploy-pipeline";
import { DeployCompileStatus } from "@/components/deploy-compile-status";
import { DeployDraftStage } from "@/components/deploy-draft-stage";
import { DeployGatesStage } from "@/components/deploy-gates-stage";
import {
  defaultBehaviorNotes,
  DeployReviewCard,
} from "@/components/deploy-review-card";
import { DeploySuccessCard } from "@/components/deploy-success-card";
import { DeployWizardShell } from "@/components/deploy-wizard-shell";
import { SimulationPlayer } from "@/components/simulation/simulation-player";
import {
  isCompileError,
  isCompileSuccess,
  postCompile,
} from "@/lib/client/compile-api";
import {
  loadConstructorArgs,
  loadDeployDraft,
  saveConstructorArgs,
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
  preReviewGatesPass,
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
import { buildPipelineLogs } from "@/lib/deploy/pipeline-logs";
import { receiptGasFields } from "@/lib/deploy/receipt-gas";
import { stageFromFlowStep } from "@/lib/deploy/ui-stages";
import { verifyDeployedContract } from "@/lib/deploy/verify-deployment";
import { resolvePastedContractName } from "@/lib/pipeline/validate-source";
import type { ConstructorInput } from "@/lib/pipeline/types";
import { createFallbackPublicClient } from "@/lib/rpc/public-client";
import { pointWalletAtProxy } from "@/lib/rpc/wallet-rpc";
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

/** Stable fallback so `?? []` does not allocate a new array every render. */
const EMPTY_CONSTRUCTOR_INPUTS: readonly ConstructorInput[] = [];

export function DeployPanel() {
  const { address, isConnected, connector } = useAccount();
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
  const walletRpcReadyRef = useRef<number | null>(null);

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

  const constructorInputs =
    artifacts?.deployHints.constructorInputs ?? EMPTY_CONSTRUCTOR_INPUTS;
  const needsConstructorArgs =
    artifacts?.deployHints.requiresConstructorArgs ?? false;

  const constructorParsed = useMemo(
    () => parseConstructorArgs(constructorInputs, constructorArgs),
    [constructorInputs, constructorArgs],
  );

  // Restore constructor args when a new compile result arrives (do not wipe
  // values the user already entered for this contract/chain).
  useEffect(() => {
    if (!artifacts) {
      return;
    }
    const inputs = artifacts.deployHints.constructorInputs;
    const saved =
      loadConstructorArgs({
        contractName: artifacts.contractName,
        chainId: artifacts.chainId,
      }) ?? null;

    setConstructorArgs((prev) => {
      // Keep in-memory edits if length still matches this ABI.
      if (prev.length === inputs.length && prev.some((v) => v.trim())) {
        return prev;
      }
      return inputs.map((input, index) => {
        const prior = saved?.[index]?.trim() ?? "";
        if (prior) return prior;
        if (input.type === "address" && address) {
          return address;
        }
        return "";
      });
    });
    setImmutableAck(false);
    setSimulation({ status: "idle" });
    // Intentionally keyed on artifacts identity only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  /** Advance to Review once every gate except immutability ack is green. */
  const canEnterReview = preReviewGatesPass(gates);

  // Persist constructor args whenever the user edits them.
  useEffect(() => {
    if (!artifactsCurrent || !artifacts || constructorArgs.length === 0) {
      return;
    }
    saveConstructorArgs(
      {
        contractName: artifacts.contractName,
        chainId: artifacts.chainId,
      },
      constructorArgs,
    );
    if (draft) {
      saveDeployDraft({
        contractSource: source,
        contractName: contractName.trim() || draft.contractName,
        chainId: targetChainId,
        summary: draft.summary,
        ...(draft.simulation ? { simulation: draft.simulation } : {}),
        sessionId: draft.sessionId,
        originalDeploymentId: draft.originalDeploymentId,
        conversionLocked: draft.conversionLocked,
        constructorArgs,
      });
    }
  }, [
    constructorArgs,
    artifacts,
    artifactsCurrent,
    draft,
    source,
    contractName,
    targetChainId,
  ]);

  // Advance step machine for gating / ready (without clobbering deploy phases).
  // Dwell briefly on the "all checks passed" gates UI so the user can see it.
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
    if (step === "compiled") {
      return;
    }
    if (canEnterReview) {
      if (step === "ready") {
        return;
      }
      const timer = window.setTimeout(() => {
        setStep("ready");
      }, 1800);
      return () => window.clearTimeout(timer);
    }
    if (step !== "gating") {
      setStep("gating");
    }
  }, [artifactsCurrent, artifacts, canEnterReview, step]);

  // Run / re-run simulation when prerequisites are met (debounced to avoid
  // hammering public Fuji RPCs while typing constructor args).
  useEffect(() => {
    const setIfChanged = (next: SimulationState) => {
      setSimulation((prev) => {
        if (prev.status === "idle" && next.status === "idle") {
          return prev;
        }
        if (
          prev.status === "skipped" &&
          next.status === "skipped" &&
          prev.message === next.message
        ) {
          return prev;
        }
        if (prev.status === "running" && next.status === "running") {
          return prev;
        }
        return next;
      });
    };

    if (!artifactsCurrent || !artifacts) {
      setIfChanged({ status: "idle" });
      return;
    }
    if (!isConnected || !address) {
      setIfChanged({
        status: "skipped",
        message: "Connect a wallet to simulate deployment.",
      });
      return;
    }
    if (!onCorrectChain) {
      setIfChanged({
        status: "skipped",
        message: `Switch to ${targetChain?.name ?? `chain ${targetChainId}`} to simulate.`,
      });
      return;
    }
    if (!constructorParsed.ok) {
      setIfChanged({
        status: "skipped",
        message: constructorParsed.message,
      });
      return;
    }

    const rpcClient =
      createFallbackPublicClient(artifacts.chainId) ?? publicClient ?? null;
    if (!rpcClient) {
      setIfChanged({
        status: "skipped",
        message: "RPC client not ready yet.",
      });
      return;
    }

    const gen = ++simulateGenRef.current;
    setIfChanged({ status: "running" });

    const timer = window.setTimeout(() => {
      void (async () => {
        const outcome: SimulationOutcome = await simulateContractDeploy({
          publicClient: rpcClient,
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
    }, 450);

    return () => window.clearTimeout(timer);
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
        ...(draft?.simulation ? { simulation: draft.simulation } : {}),
        sessionId: draft?.sessionId,
        originalDeploymentId: draft?.originalDeploymentId,
        conversionLocked: draft?.conversionLocked,
        constructorArgs,
      });
      setDraft(saved);
    },
    [
      draft?.summary,
      draft?.simulation,
      draft?.sessionId,
      draft?.originalDeploymentId,
      draft?.conversionLocked,
      contractName,
      constructorArgs,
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
      if (patch.source !== undefined && !conversionLocked) {
        const resolved = resolvePastedContractName(next.source, next.contractName);
        if (resolved.adjusted) {
          next.contractName = resolved.contractName;
        }
      }
      if (patch.source !== undefined) setSource(patch.source);
      if (next.contractName !== contractName || patch.contractName !== undefined) {
        setContractName(next.contractName);
      }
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
    const rpcClient =
      createFallbackPublicClient(artifacts.chainId) ?? publicClient ?? null;
    if (!rpcClient) {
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
        publicClient: rpcClient,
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

      const gas = receiptGasFields(receipt);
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
        ...(draft?.simulation
          ? { simulation: draft.simulation }
          : {}),
        ...(draft?.originalDeploymentId
          ? { originalDeploymentId: draft.originalDeploymentId }
          : {}),
        ...gas,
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

    const resolvedName = resolvePastedContractName(source, contractName);
    const name = resolvedName.contractName.trim();
    if (resolvedName.adjusted) {
      setContractName(name);
      persistDraftEdits({
        source,
        contractName: name,
        chainId: targetChainId,
      });
    }
    if (!name) {
      setStep("failed");
      setFlowError({
        code: "COMPILE_FAILED",
        message:
          resolvedName.detected.length > 1
            ? `Several contracts found (${resolvedName.detected.join(", ")}). Set the contract name to the one you want to deploy.`
            : "No deployable contract found in the source. Paste a complete Solidity file, or use Fix in chat.",
        causeCode: "VALIDATION_FAILED",
        details: resolvedName.detected,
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

    const COMPILE_HOLD_MS = 2600;
    const COMPILED_HOLD_MS = 1700;
    const startedAt = Date.now();
    setStep("compiling");

    const pause = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        if (controller.signal.aborted) {
          reject(new DOMException("Aborted", "AbortError"));
          return;
        }
        const timer = window.setTimeout(() => {
          controller.signal.removeEventListener("abort", onAbort);
          resolve();
        }, ms);
        const onAbort = () => {
          window.clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        };
        controller.signal.addEventListener("abort", onAbort);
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
        const remaining = COMPILE_HOLD_MS - (Date.now() - startedAt);
        if (remaining > 0) {
          await pause(remaining);
        }
        if (controller.signal.aborted) {
          return;
        }
        setArtifacts(nextArtifacts);
        setArtifactsFingerprint(fingerprint);
        setContractName(nextArtifacts.contractName);
        setStep("compiled");
        persistDraftEdits({
          source,
          contractName: nextArtifacts.contractName,
          chainId: targetChainId,
        });
        await pause(COMPILED_HOLD_MS);
        if (controller.signal.aborted) {
          return;
        }
        setStep("gating");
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

  const handleDeploy = useCallback(async () => {
    // Impossible to bypass from UI: re-check every gate.
    if (!artifacts || !artifactsCurrent || !canOpenWallet || !address) {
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

    // MetaMask's built-in Fuji RPC rate-limits eth_estimateGas and
    // eth_getBlockByNumber. Point it at our proxy, then hand it a complete
    // transaction so it only signs and broadcasts.
    try {
      const provider = (await connector?.getProvider()) as
        | {
            request: (args: {
              method: string;
              params?: unknown[];
            }) => Promise<unknown>;
          }
        | undefined;
      if (
        provider?.request &&
        walletRpcReadyRef.current !== artifacts.chainId
      ) {
        await pointWalletAtProxy(provider, artifacts.chainId);
        walletRpcReadyRef.current = artifacts.chainId;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/reject|denied|4001/i.test(message)) {
        setStep("ready");
        setFlowError({
          code: "USER_REJECTED",
          message:
            "The wallet needs to use ChainPilot's Fuji RPC. Approve the network prompt, then deploy again.",
        });
        return;
      }
      walletRpcReadyRef.current = artifacts.chainId;
    }

    const gas =
      simulation.status === "ok" && simulation.gas > BigInt(0)
        ? (simulation.gas * BigInt(120)) / BigInt(100)
        : BigInt(3_000_000);

    let nonce: number | undefined;
    let maxFeePerGas: bigint | undefined;
    let maxPriorityFeePerGas: bigint | undefined;
    const rpc = createFallbackPublicClient(artifacts.chainId);
    if (rpc) {
      try {
        const [nextNonce, fees] = await Promise.all([
          rpc.getTransactionCount({ address, blockTag: "pending" }),
          rpc.estimateFeesPerGas(),
        ]);
        nonce = nextNonce;
        maxFeePerGas = fees.maxFeePerGas;
        maxPriorityFeePerGas = fees.maxPriorityFeePerGas;
      } catch (error) {
        console.warn("[deploy] nonce/fee lookup failed", error);
      }
    }

    deployContract({
      abi: artifacts.abi as Abi,
      bytecode: artifacts.bytecode as Hex,
      args: constructorParsed.args,
      chainId: artifacts.chainId,
      gas,
      nonce,
      ...(maxFeePerGas !== undefined && maxPriorityFeePerGas !== undefined
        ? {
            maxFeePerGas,
            maxPriorityFeePerGas,
            type: "eip1559" as const,
          }
        : {}),
    });
  }, [
    artifacts,
    artifactsCurrent,
    canOpenWallet,
    constructorParsed,
    deployContract,
    simulation,
    address,
    connector,
  ]);

  const handleFixInChat = () => {
    if (!flowError || flowError.code !== "COMPILE_FAILED") {
      return;
    }
    const resolved = resolvePastedContractName(source, contractName);
    persistDraftEdits({
      source,
      contractName: resolved.contractName || contractName,
      chainId: targetChainId,
    });
    savePendingCompileError({
      code: flowError.causeCode ?? flowError.code,
      message: flowError.message,
      details: flowError.details,
      contractSource: source,
      contractName: resolved.contractName || contractName,
      chainId: targetChainId,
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

  const pipelineLogs = useMemo(
    () =>
      buildPipelineLogs({
        step,
        draftSummary: draft?.summary,
        hasDraft: Boolean(draft),
        contractName,
        artifacts: artifactsCurrent ? artifacts : null,
        artifactsCurrent,
        gates,
        simulation: {
          status: simulation.status,
          estimatedFeeLabel:
            simulation.status === "ok"
              ? simulation.estimatedFeeLabel
              : undefined,
        },
        deployTxHash: deployTxHash ?? null,
        flowError,
        verifiedAddress: verifiedRecord?.address ?? null,
      }),
    [
      step,
      draft,
      contractName,
      artifacts,
      artifactsCurrent,
      gates,
      simulation,
      deployTxHash,
      flowError,
      verifiedRecord?.address,
    ],
  );

  if (!hydratedDraft) {
    return (
      <p className="text-sm text-muted-foreground">Loading draft…</p>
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

  const uiStage = stageFromFlowStep(step, {
    hasArtifacts: Boolean(artifactsCurrent && artifacts),
  });

  const compileError =
    flowError &&
    (flowError.code === "COMPILE_FAILED" ||
      flowError.code === "UNSUPPORTED_CHAIN")
      ? flowError
      : null;

  const otherFlowError =
    flowError &&
    flowError.code !== "COMPILE_FAILED" &&
    flowError.code !== "UNSUPPORTED_CHAIN"
      ? flowError
      : null;

  return (
    <DeployWizardShell
      stage={uiStage}
      header={
        <DeployPipeline
          step={step}
          logs={pipelineLogs}
          hasArtifacts={Boolean(artifactsCurrent && artifacts)}
          hasTxHash={Boolean(deployTxHash)}
          compact={uiStage === "gates" || uiStage === "review" || uiStage === "progress"}
        />
      }
    >
      {uiStage === "draft" ? (
        <DeployDraftStage
          draftSummary={draft?.summary}
          hasDraft={Boolean(draft)}
          conversionLocked={conversionLocked}
          originalDeploymentId={draft?.originalDeploymentId}
          contractName={contractName}
          source={source}
          targetChainId={targetChainId}
          targetChain={targetChain}
          compiling={compiling}
          staleArtifacts={Boolean(artifacts && !artifactsCurrent)}
          onContractNameChange={(value) =>
            onDraftFieldChange({ contractName: value })
          }
          onSourceChange={(value) => onDraftFieldChange({ source: value })}
          onChainIdChange={(chainId) => onDraftFieldChange({ chainId })}
          onCompile={() => void handleCompile()}
        />
      ) : null}

      {uiStage === "compile" ? (
        <div className="flex flex-col gap-5">
          <DeployCompileStatus
            compiling={compiling}
            artifacts={artifactsCurrent ? artifacts : null}
            error={compileError}
            stale={Boolean(artifacts && !artifactsCurrent)}
            onFixInChat={handleFixInChat}
          />
          {step === "failed" && !artifactsCurrent ? (
            <button
              type="button"
              onClick={() => {
                setFlowError(null);
                setStep("draft");
              }}
              className="inline-flex h-10 w-fit items-center justify-center rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground shadow-soft hover:bg-muted"
            >
              Back to draft
            </button>
          ) : null}
        </div>
      ) : null}

      {uiStage === "gates" && showPostCompile && artifacts ? (
        <DeployGatesStage
          targetChainId={targetChainId}
          targetChain={targetChain}
          needsConstructorArgs={needsConstructorArgs}
          constructorInputs={constructorInputs}
          constructorArgs={constructorArgs}
          onConstructorArgChange={(index, value) => {
            const next = [...constructorArgs];
            next[index] = value;
            setConstructorArgs(next);
          }}
          gates={gates}
          switching={isSwitching}
          onSwitchToTarget={() =>
            switchChain?.({ chainId: targetChainId })
          }
          simulating={simulation.status === "running"}
          errorSlot={
            otherFlowError ? (
              <div className="rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                <p role="alert">
                  <span className="font-mono text-xs">
                    {otherFlowError.code}
                  </span>
                  {" — "}
                  {messageForDeployError(otherFlowError)}
                </p>
              </div>
            ) : null
          }
        />
      ) : null}

      {uiStage === "review" && showPostCompile && artifacts && review ? (
        <section className="flex flex-col gap-5">
          <DeployReviewCard
            review={review}
            constructorInputs={constructorInputs}
            constructorValues={constructorArgs}
            behaviorNotes={defaultBehaviorNotes(needsConstructorArgs)}
            immutableAck={immutableAck}
            onImmutableAckChange={setImmutableAck}
            disabled={false}
            simulationHref={draft?.simulation ? "/simulate" : undefined}
          />

          {draft?.simulation ? (
            <div className="glass overflow-hidden rounded-2xl border p-5 shadow-soft md:p-6">
              <SimulationPlayer
                model={draft.simulation}
                networkName={review.networkName}
                compact
              />
            </div>
          ) : null}

          {showDeployButton ? (
            <button
              type="button"
              onClick={handleDeploy}
              className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-gradient-primary px-5 text-sm font-semibold text-primary-foreground shadow-button hover:opacity-95 sm:w-fit"
            >
              Deploy Contract
            </button>
          ) : (
            <p className="text-xs text-muted-foreground">
              Deploy Contract stays hidden until every safety check passes.
            </p>
          )}

          {otherFlowError ? (
            <div className="rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <p role="alert">
                <span className="font-mono text-xs">{otherFlowError.code}</span>
                {" — "}
                {messageForDeployError(otherFlowError)}
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {uiStage === "progress" ? (
        <section className="glass relative flex flex-col items-center gap-5 overflow-hidden rounded-2xl border px-6 py-12 text-center shadow-soft">
          <div className="pointer-events-none absolute inset-0 bg-hero-glow opacity-40" />
          <div className="relative grid size-14 place-items-center">
            <span className="absolute inset-0 animate-pulse rounded-full bg-primary/15" />
            <span className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
          <div className="relative space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              On-chain progress
            </p>
            <p className="text-lg font-medium text-foreground" role="status">
              {loadingLabel ?? DEPLOY_FLOW_STEP_LABELS_SAFE[step] ?? step}
            </p>
          </div>

          {deployTxHash ? (
            <p className="relative max-w-full break-all text-sm text-muted-foreground">
              Tx:{" "}
              {explorerTxUrl(targetChainId, deployTxHash) ? (
                <a
                  href={explorerTxUrl(targetChainId, deployTxHash)!}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-foreground underline underline-offset-2"
                >
                  {deployTxHash}
                </a>
              ) : (
                <span className="font-mono text-foreground">{deployTxHash}</span>
              )}
            </p>
          ) : null}

          {otherFlowError ? (
            <div className="relative rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-left text-sm text-destructive">
              <p role="alert">
                <span className="font-mono text-xs">{otherFlowError.code}</span>
                {" — "}
                {messageForDeployError(otherFlowError)}
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {uiStage === "done" ? (
        <section className="flex flex-col gap-5">
          {step === "success" && verifiedRecord && verifiedOwner ? (
            <DeploySuccessCard
              record={verifiedRecord}
              ownerAddress={verifiedOwner}
            />
          ) : null}

          {step === "failed" ? (
            <div className="flex flex-col gap-4">
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200">
                <p role="alert">
                  {otherFlowError || flowError ? (
                    <>
                      <span className="font-mono text-xs">
                        {(otherFlowError ?? flowError)!.code}
                      </span>
                      {" — "}
                      {messageForDeployError((otherFlowError ?? flowError)!)}
                    </>
                  ) : (
                    "Deployment failed."
                  )}
                </p>
              </div>
              {showPostCompile && artifacts && review ? (
                <button
                  type="button"
                  onClick={() => {
                    setFlowError(null);
                    setStep("ready");
                  }}
                  className="inline-flex h-10 w-fit items-center justify-center rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground shadow-soft hover:bg-muted"
                >
                  Back to review
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </DeployWizardShell>
  );
}

const DEPLOY_FLOW_STEP_LABELS_SAFE: Partial<Record<DeployFlowStep, string>> = {
  deploying: "Confirm in your wallet…",
  confirming: "Waiting for transaction confirmation…",
  verifying: "Verifying on-chain…",
};
