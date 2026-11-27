"use client";

/**
 * Phase 6 — Compile via POST /api/compile, then deploy with the user's wallet
 * (wagmi useDeployContract). Never uses a server/custodial key.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Abi, Address, Hex } from "viem";
import {
  useAccount,
  useChainId,
  useDeployContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
} from "wagmi";

import { NetworkSwitcher } from "@/components/network-switcher";
import {
  isCompileError,
  isCompileSuccess,
  postCompile,
  type CompileSuccessResponse,
} from "@/lib/client/compile-api";
import {
  loadDeployDraft,
  savePendingCompileError,
  type DeployDraft,
} from "@/lib/client/deploy-draft";
import {
  formatSupportedChainsList,
  getSupportedChain,
  isSupportedChain,
} from "@/lib/chains";
import { useMainnetRiskAck } from "@/lib/use-mainnet-risk-ack";

function explorerAddressUrl(chainId: number, address: string): string | null {
  const chain = getSupportedChain(chainId);
  if (!chain) {
    return null;
  }
  return `${chain.explorer.url}/address/${address}`;
}

function explorerTxUrl(chainId: number, hash: string): string | null {
  const chain = getSupportedChain(chainId);
  if (!chain) {
    return null;
  }
  return `${chain.explorer.url}/tx/${hash}`;
}

export function DeployPanel() {
  const { address, isConnected } = useAccount();
  const walletChainId = useChainId();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const { mainnetRiskAcknowledged, hydrated } = useMainnetRiskAck();
  const {
    deployContract,
    data: deployTxHash,
    error: deployError,
    isPending: isDeploying,
    reset: resetDeploy,
  } = useDeployContract();

  const [draft, setDraft] = useState<DeployDraft | null>(null);
  const [hydratedDraft, setHydratedDraft] = useState(false);
  const [source, setSource] = useState("");
  const [contractName, setContractName] = useState("");
  const [targetChainId, setTargetChainId] = useState<number>(43_113);
  const [constructorArgs, setConstructorArgs] = useState<string[]>([]);

  const [compileResult, setCompileResult] =
    useState<CompileSuccessResponse | null>(null);
  const [compileBusy, setCompileBusy] = useState(false);
  const [compileErrorText, setCompileErrorText] = useState<string | null>(null);
  const [compileErrorPayload, setCompileErrorPayload] = useState<{
    code: string;
    message: string;
    details?: string[];
  } | null>(null);

  const {
    data: receipt,
    isLoading: isConfirming,
    isSuccess: isConfirmed,
    error: receiptError,
  } = useWaitForTransactionReceipt({
    hash: deployTxHash,
  });

  useEffect(() => {
    const loaded = loadDeployDraft();
    setDraft(loaded);
    if (loaded) {
      setSource(loaded.contractSource);
      setContractName(loaded.contractName);
      setTargetChainId(loaded.chainId);
    }
    setHydratedDraft(true);
  }, []);

  const targetChain = getSupportedChain(targetChainId);
  const onCorrectChain =
    isConnected && isSupportedChain(walletChainId) && walletChainId === targetChainId;

  const mainnetBlocked =
    targetChain?.requiresRiskAcknowledgement &&
    hydrated &&
    !mainnetRiskAcknowledged;

  const constructorInputs = compileResult?.deployHints.constructorInputs ?? [];
  const needsConstructorArgs =
    compileResult?.deployHints.requiresConstructorArgs ?? false;

  useEffect(() => {
    if (!compileResult) {
      return;
    }
    setConstructorArgs(
      compileResult.deployHints.constructorInputs.map(() => ""),
    );
  }, [compileResult]);

  const deployedAddress = useMemo(() => {
    const addr = receipt?.contractAddress;
    return addr ? (addr as Address) : null;
  }, [receipt]);

  const handleCompile = useCallback(async () => {
    setCompileBusy(true);
    setCompileErrorText(null);
    setCompileErrorPayload(null);
    setCompileResult(null);
    resetDeploy();

    try {
      const result = await postCompile({
        source,
        contractName: contractName.trim(),
        chainId: targetChainId,
      });

      if (isCompileSuccess(result)) {
        setCompileResult(result);
        return;
      }

      if (isCompileError(result)) {
        setCompileErrorText(`${result.code}: ${result.message}`);
        setCompileErrorPayload({
          code: result.code,
          message: result.message,
          details: result.details,
        });
      }
    } catch (error) {
      setCompileErrorText(
        error instanceof Error ? error.message : "Compile request failed.",
      );
    } finally {
      setCompileBusy(false);
    }
  }, [source, contractName, targetChainId, resetDeploy]);

  const handleDeploy = useCallback(() => {
    if (!compileResult || !isConnected) {
      return;
    }
    if (!onCorrectChain) {
      return;
    }
    if (mainnetBlocked) {
      return;
    }
    if (needsConstructorArgs) {
      const missing = constructorInputs.some(
        (_, i) => !constructorArgs[i]?.trim(),
      );
      if (missing) {
        setCompileErrorText(
          "Fill every constructor argument before deploying.",
        );
        return;
      }
    }

    const args = needsConstructorArgs
      ? constructorInputs.map((input, i) => {
          const raw = constructorArgs[i]?.trim() ?? "";
          if (input.type.startsWith("uint") || input.type.startsWith("int")) {
            return BigInt(raw);
          }
          if (input.type === "bool") {
            return raw === "true" || raw === "1";
          }
          return raw;
        })
      : [];

    deployContract({
      abi: compileResult.abi as Abi,
      bytecode: compileResult.bytecode as Hex,
      args,
      chainId: targetChainId,
    });
  }, [
    compileResult,
    isConnected,
    onCorrectChain,
    mainnetBlocked,
    needsConstructorArgs,
    constructorInputs,
    constructorArgs,
    deployContract,
    targetChainId,
  ]);

  const handleFixInChat = () => {
    if (!compileErrorPayload) {
      return;
    }
    savePendingCompileError(compileErrorPayload);
  };

  if (!hydratedDraft) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading draft…</p>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {!draft && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
          No draft from chat yet. Generate one on{" "}
          <Link href="/chat" className="font-medium underline underline-offset-2">
            /chat
          </Link>
          , or paste Solidity below.
        </div>
      )}

      {draft?.summary && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Draft from chat: {draft.summary}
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
            onChange={(e) => setContractName(e.target.value)}
            spellCheck={false}
            className="h-11 rounded-md border border-zinc-300 bg-white px-3 font-mono text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            Target chain ID
          </span>
          <input
            type="number"
            value={targetChainId}
            onChange={(e) => setTargetChainId(Number(e.target.value))}
            className="h-11 rounded-md border border-zinc-300 bg-white px-3 font-mono text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <span className="text-xs text-zinc-500">
            {targetChain
              ? targetChain.name
              : `Unsupported — ${formatSupportedChainsList()}`}
          </span>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            Solidity source
          </span>
          <textarea
            value={source}
            onChange={(e) => setSource(e.target.value)}
            rows={14}
            spellCheck={false}
            className="resize-y rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-xs leading-5 outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
        <button
          type="button"
          onClick={() => void handleCompile()}
          disabled={
            compileBusy || !source.trim() || !contractName.trim() || !targetChain
          }
          className="inline-flex h-11 w-fit items-center justify-center rounded-md bg-zinc-900 px-5 text-sm font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {compileBusy ? "Compiling…" : "Compile"}
        </button>
      </section>

      {compileErrorText && (
        <div className="flex flex-col gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          <p role="alert">{compileErrorText}</p>
          {compileErrorPayload?.details?.slice(0, 5).map((d) => (
            <p key={d} className="font-mono text-xs opacity-90">
              {d}
            </p>
          ))}
          {compileErrorPayload && (
            <Link
              href="/chat"
              onClick={handleFixInChat}
              className="w-fit text-sm font-medium underline underline-offset-2"
            >
              Fix in chat
            </Link>
          )}
        </div>
      )}

      {compileResult && (
        <section className="flex flex-col gap-4 rounded-lg border border-zinc-200 bg-white px-4 py-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
            Artifacts
          </h2>
          <dl className="grid gap-2 text-sm">
            <div>
              <dt className="inline font-medium">Bytecode size: </dt>
              <dd className="inline font-mono">
                {compileResult.deployHints.estimatedBytecodeSize} bytes
              </dd>
            </div>
            <div>
              <dt className="inline font-medium">Compiler: </dt>
              <dd className="inline font-mono">
                {compileResult.compiler.version} /{" "}
                {compileResult.compiler.evmVersion}
              </dd>
            </div>
            {compileResult.deployHints.mainnetWarning && (
              <p className="text-amber-800 dark:text-amber-200">
                {compileResult.deployHints.mainnetWarning}
              </p>
            )}
            {compileResult.warnings.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-zinc-500">
                {compileResult.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
          </dl>

          {needsConstructorArgs && (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Constructor arguments
              </p>
              {constructorInputs.map((input, index) => (
                <label key={`${input.name}-${index}`} className="flex flex-col gap-1 text-sm">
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
              Network for deploy
            </h3>
            <NetworkSwitcher />
          </div>

          {!isConnected && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Connect your wallet to deploy. ChainPilot never holds a deploy key.
            </p>
          )}

          {isConnected && !onCorrectChain && targetChain && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-amber-800 dark:text-amber-200">
                Wallet is on chain {walletChainId}; draft targets{" "}
                {targetChain.name} ({targetChainId}).
              </p>
              <button
                type="button"
                disabled={isSwitching || !switchChain}
                onClick={() => switchChain?.({ chainId: targetChainId })}
                className="inline-flex h-10 w-fit items-center justify-center rounded-md bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
              >
                {isSwitching
                  ? "Switching…"
                  : `Switch to ${targetChain.name}`}
              </button>
            </div>
          )}

          {mainnetBlocked && (
            <p className="text-sm text-amber-800 dark:text-amber-200">
              Acknowledge mainnet risk in the network section before deploying
              to Avalanche C-Chain.
            </p>
          )}

          <button
            type="button"
            onClick={handleDeploy}
            disabled={
              !isConnected ||
              !onCorrectChain ||
              mainnetBlocked ||
              isDeploying ||
              isConfirming
            }
            className="inline-flex h-11 w-fit items-center justify-center rounded-md bg-emerald-700 px-5 text-sm font-medium text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isDeploying
              ? "Confirm in wallet…"
              : isConfirming
                ? "Waiting for confirmation…"
                : "Deploy with wallet"}
          </button>

          {(deployError || receiptError) && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {deployError?.message ?? receiptError?.message}
            </p>
          )}

          {deployTxHash && (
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

          {isConfirmed && deployedAddress && (
            <div className="rounded-md bg-emerald-500/10 px-3 py-3 text-sm text-emerald-900 dark:text-emerald-100">
              <p className="font-medium">Deployed</p>
              <p className="mt-1 break-all font-mono">{deployedAddress}</p>
              {address && (
                <p className="mt-2 text-xs opacity-90">
                  Deployer wallet:{" "}
                  <span className="font-mono">{address}</span>
                </p>
              )}
              {explorerAddressUrl(targetChainId, deployedAddress) && (
                <a
                  href={explorerAddressUrl(targetChainId, deployedAddress)!}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block font-medium underline underline-offset-2"
                >
                  View on {targetChain?.explorer.name ?? "explorer"}
                </a>
              )}
              <p className="mt-2">
                Confirm{" "}
                <code className="font-mono text-xs">owner()</code> on{" "}
                <Link href="/" className="underline underline-offset-2">
                  Verify
                </Link>
                .
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
