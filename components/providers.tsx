"use client";

/**
 * Client-side wallet providers for ChainPilot.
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

/** Matches ChainPilot gold primary (oklch ~85°) for modal contrast on dark UI. */
const rainbowTheme = darkTheme({
  accentColor: "#e8c547",
  accentColorForeground: "#1a1608",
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
