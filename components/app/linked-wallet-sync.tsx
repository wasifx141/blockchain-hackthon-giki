"use client";

/**
 * When the signed-in user connects a browser wallet anywhere in the workspace,
 * persist that address on their AvaCore account for Cursor MCP deploys.
 */

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useAccount } from "wagmi";

import { fetchAuthMe, linkWalletAddress } from "@/lib/client/auth-api";

export function LinkedWalletSync() {
  const { address, isConnected } = useAccount();
  const attemptRef = useRef<string | null>(null);
  const knownLinkedRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const me = await fetchAuthMe();
      if (cancelled || !me.ok) return;
      knownLinkedRef.current = me.user.linkedWalletAddress;
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isConnected || !address) return;
    const normalized = address.toLowerCase();
    const known = knownLinkedRef.current;
    if (known && known.toLowerCase() === normalized) {
      attemptRef.current = normalized;
      return;
    }
    if (attemptRef.current === normalized) return;

    let cancelled = false;
    attemptRef.current = normalized;
    void (async () => {
      // Wait for /me if it has not resolved yet.
      if (knownLinkedRef.current === undefined) {
        const me = await fetchAuthMe();
        if (cancelled) return;
        if (me.ok) {
          knownLinkedRef.current = me.user.linkedWalletAddress;
          if (
            me.user.linkedWalletAddress &&
            me.user.linkedWalletAddress.toLowerCase() === normalized
          ) {
            return;
          }
        }
      }

      const previous = knownLinkedRef.current ?? null;
      const result = await linkWalletAddress(address);
      if (cancelled) return;
      if (!result.ok) {
        attemptRef.current = null;
        return;
      }
      knownLinkedRef.current = result.user.linkedWalletAddress;
      const same =
        previous &&
        result.user.linkedWalletAddress &&
        previous.toLowerCase() === result.user.linkedWalletAddress.toLowerCase();
      if (!same) {
        toast.success(
          previous
            ? "Linked wallet updated for Cursor deploys"
            : "Wallet linked for Cursor deploys",
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [address, isConnected]);

  return null;
}
