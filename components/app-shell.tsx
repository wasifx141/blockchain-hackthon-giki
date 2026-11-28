"use client";

/**
 * Legacy shared chrome (kept for compatibility).
 * Workspace pages use AppSidebar + AppTopbar instead.
 */
import { ConnectButton } from "@rainbow-me/rainbowkit";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const NAV = [
  { href: "/chat", label: "Generate" },
  { href: "/deploy", label: "Deploy" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/settings?tab=wallet", label: "Wallet" },
] as const;

type AppShellProps = {
  children: ReactNode;
  /** Small subtitle under the brand (e.g. "Phase 5"). */
  phaseLabel?: string;
};

export function AppShell({ children, phaseLabel }: AppShellProps) {
  const pathname = usePathname();

  return (
    <div className="flex flex-1 flex-col bg-background font-sans">
      <header className="flex flex-col gap-3 border-b border-border px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <div>
            <Link
              href="/"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              ChainPilot
            </Link>
            {phaseLabel ? (
              <p className="text-xs text-muted-foreground">{phaseLabel}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Avalanche · your wallet
              </p>
            )}
          </div>
          <nav className="flex flex-wrap gap-1" aria-label="Primary">
            {NAV.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    active
                      ? "rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
                      : "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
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
