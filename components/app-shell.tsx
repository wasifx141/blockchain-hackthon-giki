"use client";

/**
 * Shared chrome: brand, route nav, ConnectButton.
 */
import { ConnectButton } from "@rainbow-me/rainbowkit";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const NAV = [
  { href: "/", label: "Verify" },
  { href: "/chat", label: "Generate" },
  { href: "/deploy", label: "Deploy" },
  { href: "/dashboard", label: "Dashboard" },
] as const;

type AppShellProps = {
  children: ReactNode;
  /** Small subtitle under the brand (e.g. "Phase 5"). */
  phaseLabel?: string;
};

export function AppShell({ children, phaseLabel }: AppShellProps) {
  const pathname = usePathname();

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
      <header className="flex flex-col gap-3 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <div>
            <Link
              href="/"
              className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
            >
              ChainPilot
            </Link>
            {phaseLabel ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {phaseLabel}
              </p>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Avalanche · your wallet
              </p>
            )}
          </div>
          <nav className="flex flex-wrap gap-1" aria-label="Primary">
            {NAV.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    active
                      ? "rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "rounded-md px-3 py-1.5 text-sm font-medium text-zinc-600 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <ConnectButton showBalance={false} chainStatus="icon" />
      </header>
      {children}
    </div>
  );
}
