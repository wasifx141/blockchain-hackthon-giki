"use client";

import { ThemeToggle } from "./theme-toggle";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  Search,
  Bell,
  ChevronDown,
  User,
  CreditCard,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { useCallback, useState } from "react";
import { useAccount, useChainId, useSwitchChain } from "wagmi";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getSupportedChain,
  getUiEnabledChains,
} from "@/lib/chains";
import { clearDummyAuthSession } from "@/lib/dummy-auth";
import { useMainnetRiskAck } from "@/lib/use-mainnet-risk-ack";
import { cn } from "@/lib/utils";

const titles: Record<string, string> = {
  dashboard: "Dashboard",
  chat: "Chat",
  docs: "Docs",
  simulate: "Simulation",
  deployments: "Deployments",
  deploy: "Deploy",
  convert: "Convert",
  history: "History",
  settings: "Settings",
  verify: "Verify",
  new: "New deployment",
};

/**
 * Workspace top bar. Wallet connect uses real RainbowKit (not Lovable fake WalletButton).
 * Network dropdown switches via wagmi among ChainPilot-supported chains.
 */
export function AppTopbar() {
  const pathname = usePathname();
  const crumbs = pathname.split("/").filter(Boolean);
  const chainId = useChainId();
  const { isConnected } = useAccount();
  const { switchChain, isPending } = useSwitchChain();
  const {
    mainnetRiskAcknowledged,
    hydrated,
  } = useMainnetRiskAck();
  const [localError, setLocalError] = useState<string | null>(null);

  const enabledChains = getUiEnabledChains(
    hydrated ? mainnetRiskAcknowledged : false,
  );
  const current = getSupportedChain(chainId);

  const handleSwitch = useCallback(
    (targetId: string) => {
      setLocalError(null);
      const id = Number(targetId);
      if (!switchChain) {
        setLocalError("Wallet cannot switch chains programmatically.");
        return;
      }
      switchChain(
        { chainId: id },
        {
          onError: (err) => setLocalError(err.message),
        },
      );
    },
    [switchChain],
  );

  return (
    <header className="sticky top-0 z-20 border-b border-border/60 bg-background/90 shadow-sm md:bg-background/55 md:backdrop-blur-2xl md:backdrop-saturate-150">
      <div className="flex h-14 items-center gap-4 px-4 md:px-7">
        <SidebarTrigger className="size-8 text-muted-foreground hover:text-foreground" />
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden text-muted-foreground sm:inline">
            ChainPilot
          </span>
          {crumbs.map((c, i) => (
            <span key={`${c}-${i}`} className="flex min-w-0 items-center gap-2">
              <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground/60 sm:block" />
              <span
                className={
                  i === crumbs.length - 1
                    ? "truncate font-medium text-foreground"
                    : "truncate text-muted-foreground"
                }
              >
                {titles[c] ?? c}
              </span>
            </span>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {/* TODO: Connect command palette / search */}
          <button
            type="button"
            className="hidden h-8 items-center gap-3 rounded-full border px-4 text-xs text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground md:inline-flex"
          >
            <Search className="size-3.5" /> Search
            <kbd className="ml-3 font-mono text-[10px] text-muted-foreground/70">
              ⌘K
            </kbd>
          </button>
          <ThemeToggle />
          {/* TODO: Connect to real notifications */}
          <button
            type="button"
            aria-label="Notifications"
            className="relative grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Bell className="size-4" />
            <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary ring-2 ring-background" />
          </button>
          <div className="mx-1 hidden h-5 w-px bg-border sm:block" />
          <div className="flex items-center gap-1 rounded-full border bg-card/60 p-0.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Network"
                  disabled={!isConnected || isPending}
                  className="hidden h-7 items-center gap-2 rounded-full pl-1.5 pr-3 text-xs text-foreground transition-colors hover:bg-accent disabled:opacity-50 sm:inline-flex"
                >
                  <span
                    className={cn(
                      "inline-grid size-5 place-items-center rounded-full bg-primary/10 text-[8px] font-semibold text-primary ring-1 ring-inset ring-primary/20",
                    )}
                  >
                    {(current?.nativeCurrency.symbol ?? "?").slice(0, 3)}
                  </span>
                  <span className="max-w-[9rem] truncate">
                    {current?.name ?? (isConnected ? "Unsupported" : "Network")}
                  </span>
                  <ChevronDown className="size-3 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  Switch network
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={String(chainId)}
                  onValueChange={handleSwitch}
                >
                  {enabledChains.map((c) => (
                    <DropdownMenuRadioItem
                      key={c.id}
                      value={String(c.id)}
                      className="gap-3"
                    >
                      <span className="inline-grid size-5 place-items-center rounded-full bg-primary/10 text-[8px] font-semibold text-primary ring-1 ring-inset ring-primary/20">
                        {c.nativeCurrency.symbol.slice(0, 3)}
                      </span>
                      <span className="flex-1 truncate">{c.name}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {c.id}
                      </span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                {localError ? (
                  <p className="px-2 py-1.5 text-xs text-destructive">
                    {localError}
                  </p>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
            <span className="mx-0.5 hidden h-4 w-px bg-border sm:block" />
            {/* Real wallet — keeps existing wagmi/RainbowKit stack */}
            <div className="[&_button]:!h-7 [&_button]:!rounded-full [&_button]:!text-xs">
              <ConnectButton
                showBalance={false}
                chainStatus="none"
                accountStatus={{
                  smallScreen: "avatar",
                  largeScreen: "address",
                }}
              />
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Account"
                className="ml-1 grid size-8 place-items-center rounded-full bg-gradient-primary text-[11px] font-semibold text-primary-foreground"
              >
                CP
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <div className="text-sm font-medium text-foreground">
                  ChainPilot
                </div>
                <div className="text-xs text-muted-foreground">
                  {/* TODO: Replace with real auth profile when available */}
                  Wallet-based identity
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <User /> Profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <CreditCard /> Billing
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link
                  href="/sign-in"
                  onClick={() => clearDummyAuthSession()}
                >
                  <LogOut /> Sign out
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
