"use client";

/**
 * Persists Avalanche mainnet risk acknowledgment in localStorage.
 * Default is false — mainnet stays locked until the user opts in.
 */
import { useCallback, useEffect, useState } from "react";

export const MAINNET_RISK_ACK_STORAGE_KEY = "chainpilot.mainnetRiskAck";

export function useMainnetRiskAck() {
  const [acknowledged, setAcknowledged] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(MAINNET_RISK_ACK_STORAGE_KEY);
      setAcknowledged(raw === "true");
    } catch {
      setAcknowledged(false);
    }
    setHydrated(true);
  }, []);

  const setMainnetRiskAcknowledged = useCallback((value: boolean) => {
    setAcknowledged(value);
    try {
      window.localStorage.setItem(
        MAINNET_RISK_ACK_STORAGE_KEY,
        value ? "true" : "false",
      );
    } catch {
      // localStorage may be unavailable; in-memory state still updates.
    }
  }, []);

  return {
    mainnetRiskAcknowledged: acknowledged,
    setMainnetRiskAcknowledged,
    hydrated,
  };
}
