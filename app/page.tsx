"use client";

import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { NetworkSwitcher } from "@/components/network-switcher";
import { OwnerChecker } from "@/components/owner-checker";
import { WalletStatus } from "@/components/wallet-status";

/**
 * Home — connect wallet, pick a supported chain, confirm deployed owner().
 */
export default function Home() {
  return (
    <AppShell phaseLabel="Avalanche · Verify">
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
        <section className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Connect, choose a network, verify owner
          </h1>
          <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Use your own wallet. ChainPilot never holds a custodial deploy key.
            Generate on{" "}
            <Link
              href="/chat"
              className="font-medium text-zinc-900 underline underline-offset-2 dark:text-zinc-100"
            >
              /chat
            </Link>
            , deploy on{" "}
            <Link
              href="/deploy"
              className="font-medium text-zinc-900 underline underline-offset-2 dark:text-zinc-100"
            >
              /deploy
            </Link>
            , then confirm{" "}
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
          <NetworkSwitcher />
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
    </AppShell>
  );
}
