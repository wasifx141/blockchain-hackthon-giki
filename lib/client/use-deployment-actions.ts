"use client";

/**
 * Shared pause / archive / unarchive / delete mutations for deployment rows.
 * Used by dashboard cards and the /deployments hub.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getAddress,
  isAddressEqual,
  type Abi,
  type Address,
  type Hex,
} from "viem";
import {
  useAccount,
  useBalance,
  useChainId,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";

import {
  deleteDeploymentApi,
  patchDeploymentApi,
} from "@/lib/client/deployments-api";
import { getSupportedChain } from "@/lib/chains";
import {
  isArchivedStatus,
  type DeploymentRecord,
} from "@/lib/deployments/types";

export type DeploymentStatusKind = "active" | "paused" | "archived" | "unknown";

export type UseDeploymentActionsArgs = {
  record: DeploymentRecord;
  walletAddress: string;
  onChanged: () => void;
};

export function useDeploymentActions({
  record,
  walletAddress,
  onChanged,
}: UseDeploymentActionsArgs) {
  const { address, isConnected } = useAccount();
  const walletChainId = useChainId();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const {
    writeContract,
    data: writeHash,
    error: writeError,
    isPending: isWriting,
    reset: resetWrite,
  } = useWriteContract();

  const [showArchive, setShowArchive] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [archiveAck, setArchiveAck] = useState(false);
  const [deleteAck, setDeleteAck] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<"pause" | "unpause" | null>(
    null,
  );
  const [patchBusy, setPatchBusy] = useState(false);

  const chain = getSupportedChain(record.chainId);
  const archived = isArchivedStatus(record.status);
  const contractAddress = record.address as Address;
  const abi = record.abi as Abi;
  const onCorrectChain = isConnected && walletChainId === record.chainId;

  const {
    data: onChainOwner,
    isFetching: ownerLoading,
    error: ownerError,
  } = useReadContract({
    address: contractAddress,
    abi,
    functionName: "owner",
    chainId: record.chainId,
    query: { enabled: !archived, retry: false },
  });

  const {
    data: paused,
    isFetching: pausedLoading,
    refetch: refetchPaused,
  } = useReadContract({
    address: contractAddress,
    abi,
    functionName: "paused",
    chainId: record.chainId,
    query: { enabled: !archived, retry: false },
  });

  const needsBalance = showArchive || showDelete;
  const { data: contractBalance, isLoading: balanceLoading } = useBalance({
    address: contractAddress,
    chainId: record.chainId,
    query: { enabled: needsBalance },
  });

  const {
    isLoading: isConfirming,
    isSuccess: writeConfirmed,
    error: receiptError,
  } = useWaitForTransactionReceipt({
    hash: writeHash,
  });

  const isOwner = useMemo(() => {
    if (!address || !onChainOwner || typeof onChainOwner !== "string") {
      return false;
    }
    try {
      return isAddressEqual(getAddress(address), getAddress(onChainOwner));
    } catch {
      return false;
    }
  }, [address, onChainOwner]);

  const status: DeploymentStatusKind = archived
    ? "archived"
    : paused === true
      ? "paused"
      : paused === false
        ? "active"
        : record.status === "paused"
          ? "paused"
          : record.status === "active"
            ? "active"
            : "unknown";

  const explorerUrl = chain
    ? `${chain.explorer.url}/address/${record.address}`
    : null;

  useEffect(() => {
    if (!writeConfirmed || !pendingAction) {
      return;
    }

    const action = pendingAction;
    let cancelled = false;

    void (async () => {
      setPatchBusy(true);
      const result = await patchDeploymentApi(record.id, {
        action: "setStatus",
        status: action === "pause" ? "paused" : "active",
        walletAddress,
      });

      if (cancelled) {
        return;
      }

      setPatchBusy(false);
      setPendingAction(null);
      resetWrite();
      void refetchPaused();

      if (!result.success) {
        setActionError(
          `On-chain ${action} succeeded, but saving status failed: ${result.message}`,
        );
        return;
      }

      onChanged();
    })();

    return () => {
      cancelled = true;
    };
  }, [
    writeConfirmed,
    pendingAction,
    record.id,
    walletAddress,
    resetWrite,
    refetchPaused,
    onChanged,
  ]);

  useEffect(() => {
    if (writeError) {
      setActionError(writeError.message);
      setPendingAction(null);
    }
  }, [writeError]);

  useEffect(() => {
    if (receiptError) {
      setActionError(receiptError.message);
      setPendingAction(null);
    }
  }, [receiptError]);

  const openArchive = useCallback(() => {
    setShowArchive(true);
    setArchiveAck(false);
    setActionError(null);
  }, []);

  const closeArchive = useCallback(() => {
    setShowArchive(false);
    setArchiveAck(false);
  }, []);

  const openDelete = useCallback(() => {
    setShowDelete(true);
    setDeleteAck(false);
    setActionError(null);
  }, []);

  const closeDelete = useCallback(() => {
    setShowDelete(false);
    setDeleteAck(false);
  }, []);

  const switchToDeployChain = useCallback(() => {
    switchChain?.({ chainId: record.chainId });
  }, [switchChain, record.chainId]);

  const pauseToggle = useCallback(() => {
    setActionError(null);
    if (!isConnected || !address) {
      setActionError("Connect your wallet to pause or unpause.");
      return;
    }
    if (!onCorrectChain) {
      setActionError(
        `Switch to ${chain?.name ?? `chain ${record.chainId}`} first.`,
      );
      return;
    }
    if (!isOwner) {
      setActionError("Only the on-chain owner can pause or unpause.");
      return;
    }

    const nextAction = paused === true ? "unpause" : "pause";
    setPendingAction(nextAction);
    writeContract({
      address: contractAddress,
      abi,
      functionName: nextAction,
      chainId: record.chainId,
      account: address,
    });
  }, [
    isConnected,
    address,
    onCorrectChain,
    chain?.name,
    record.chainId,
    isOwner,
    paused,
    writeContract,
    contractAddress,
    abi,
  ]);

  const confirmArchive = useCallback(async (): Promise<boolean> => {
    if (!archiveAck) {
      return false;
    }
    setActionError(null);
    setPatchBusy(true);
    const result = await patchDeploymentApi(record.id, {
      action: "archive",
      walletAddress,
    });
    setPatchBusy(false);

    if (!result.success) {
      setActionError(result.message);
      return false;
    }

    closeArchive();
    onChanged();
    return true;
  }, [archiveAck, record.id, walletAddress, closeArchive, onChanged]);

  const unarchive = useCallback(async (): Promise<boolean> => {
    setActionError(null);
    setPatchBusy(true);
    const result = await patchDeploymentApi(record.id, {
      action: "unarchive",
      walletAddress,
    });
    setPatchBusy(false);

    if (!result.success) {
      setActionError(result.message);
      return false;
    }

    onChanged();
    return true;
  }, [record.id, walletAddress, onChanged]);

  const confirmDelete = useCallback(async (): Promise<boolean> => {
    if (!deleteAck) {
      return false;
    }
    setActionError(null);
    setPatchBusy(true);
    const result = await deleteDeploymentApi(record.id, { walletAddress });
    setPatchBusy(false);

    if (!result.success) {
      setActionError(result.message);
      return false;
    }

    closeDelete();
    onChanged();
    return true;
  }, [deleteAck, record.id, walletAddress, closeDelete, onChanged]);

  const busy = isWriting || isConfirming || patchBusy;
  const canControl =
    isConnected && onCorrectChain && isOwner && !archived && !busy;

  return {
    chain,
    status,
    archived,
    explorerUrl,
    busy,
    canControl,
    actionError,
    setActionError,
    paused,
    pausedLoading,
    isOwner,
    onChainOwner,
    ownerLoading,
    ownerError,
    onCorrectChain,
    isConnected,
    walletChainId,
    isSwitching,
    switchToDeployChain,
    pauseToggle,
    pendingAction,
    writeHash: writeHash as Hex | undefined,
    showArchive,
    openArchive,
    closeArchive,
    archiveAck,
    setArchiveAck,
    confirmArchive,
    unarchive,
    showDelete,
    openDelete,
    closeDelete,
    deleteAck,
    setDeleteAck,
    confirmDelete,
    contractBalance,
    balanceLoading,
    patchBusy,
  };
}
