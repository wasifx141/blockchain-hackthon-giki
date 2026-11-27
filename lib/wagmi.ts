/**
 * RainbowKit + wagmi config for ChainPilot.
 * Fuji-only (chain ID 43113) — Phase 1 targets Avalanche testnet exclusively.
 */
import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { http } from "wagmi";
import { avalancheFuji } from "wagmi/chains";

const walletConnectProjectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";

const fujiRpcUrl =
  process.env.NEXT_PUBLIC_FUJI_RPC_URL ??
  "https://api.avax-test.network/ext/bc/C/rpc";

if (!walletConnectProjectId && process.env.NODE_ENV === "development") {
  console.warn(
    "[ChainPilot] NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is missing. " +
      "Get one at https://cloud.walletconnect.com and add it to .env.local",
  );
}

export const config = getDefaultConfig({
  appName: "ChainPilot",
  projectId: walletConnectProjectId || "MISSING_WALLETCONNECT_PROJECT_ID",
  chains: [avalancheFuji],
  transports: {
    [avalancheFuji.id]: http(fujiRpcUrl),
  },
  ssr: true,
});

/** Re-export for components that need the Fuji chain constant. */
export { avalancheFuji };
