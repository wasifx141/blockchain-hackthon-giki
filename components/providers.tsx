"use client";

/**
 * Client-side wallet providers for AvaCore.
 * Order matters: WagmiProvider → QueryClientProvider → RainbowKitProvider.
 */
import {
  RainbowKitProvider,
  darkTheme,
} from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { WagmiProvider } from "wagmi";

import { config } from "@/lib/wagmi";

import "@rainbow-me/rainbowkit/styles.css";

type ProvidersProps = {
  children: ReactNode;
};

/** Matches AvaCore gold primary oklch(0.76 0.13 78) for modal contrast on dark UI. */
const rainbowTheme = darkTheme({
  accentColor: "#dea645",
  accentColorForeground: "#130e0a",
  borderRadius: "large",
  overlayBlur: "small",
});

export function Providers({ children }: ProvidersProps) {
  // Create QueryClient once per client mount (avoids sharing cache across users in SSR).
  const [queryClient] = useState(() => new QueryClient());

  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={rainbowTheme}>{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
