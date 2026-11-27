"use client";

import Link from "next/link";

import { NetworkSwitcher } from "@/components/network-switcher";
import { OwnerChecker } from "@/components/owner-checker";
import { WalletStatus } from "@/components/wallet-status";

/**
 * Former home verify flow — preserved here after landing took `/`.
 * Uses real wagmi + OwnerChecker (not deleted from the project).
 */
export default function VerifyPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-8 md:px-8">
      <section className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Connect, choose a network, verify owner
        </h1>
        <p className="text-sm leading-6 text-muted-foreground">
          Use your own wallet. ChainPilot never holds a custodial deploy key.
          Generate on{" "}
          <Link
            href="/chat"
            className="font-medium text-foreground underline underline-offset-2"
          >
            /chat
          </Link>
          , deploy on{" "}
          <Link
            href="/deploy"
            className="font-medium text-foreground underline underline-offset-2"
          >
            /deploy
          </Link>
          , then confirm{" "}
          <code className="rounded bg-muted px-1 font-mono text-xs">
            owner()
          </code>{" "}
          matches your address.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Network
        </h2>
        <NetworkSwitcher />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Wallet
        </h2>
        <WalletStatus />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Verify deployment
        </h2>
        <OwnerChecker />
      </section>
    </main>
  );
}
