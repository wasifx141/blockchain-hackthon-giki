"use client";

/**
 * Brief “Copied” feedback for copy buttons.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { copyTextToClipboard } from "@/lib/client/copy-text";

export function useCopiedState(resetMs = 1600) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const copy = useCallback(
    async (key: string, text: string) => {
      setError(null);
      try {
        await copyTextToClipboard(text);
        setCopiedKey(key);
        if (timerRef.current) {
          clearTimeout(timerRef.current);
        }
        timerRef.current = setTimeout(() => {
          setCopiedKey((current) => (current === key ? null : current));
        }, resetMs);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Copy failed.");
        return false;
      }
    },
    [resetMs],
  );

  const isCopied = useCallback(
    (key: string) => copiedKey === key,
    [copiedKey],
  );

  return { copy, isCopied, error, clearError: () => setError(null) };
}
