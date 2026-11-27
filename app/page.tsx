"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";

import { OwnerChecker } from "@/components/owner-checker";
import { SwitchToFuji } from "@/components/switch-to-fuji";
import { WalletStatus } from "@/components/wallet-status";

/**
 * Phase 1 home: connect wallet, switch to Fuji, confirm deployed owner().
 */
export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
      <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
        <div>
          <p className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            ChainPilot
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Avalanche Fuji · Phase 1
          </p>
        </div>
        <ConnectButton showBalance={false} chainStatus="icon" />
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
        <section className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Connect, switch to Fuji, verify owner
          </h1>
          <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Use your own wallet. ChainPilot never holds a custodial deploy key.
            Deploy SimpleVault with Foundry, then confirm{" "}
            <code className="rounded bg-zinc-200/70 px-1 font-mono text-xs dark:bg-zinc-800">
              owner()
            </code>{" "}
            matches your address.
          </p>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
            Network
          </h2>
          <SwitchToFuji />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
            Wallet
          </h2>
          <WalletStatus />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
            Verify deployment
          </h2>
          <OwnerChecker />
        </section>
      </main>
    </div>
  );
}
