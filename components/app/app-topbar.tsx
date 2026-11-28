"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  ChevronDown,
  User,
  Wallet as WalletIcon,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAccount, useChainId, useSwitchChain } from "wagmi";
import { ThemeToggle } from "@/components/app/theme-toggle";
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
import { fetchAuthMe, logoutAuth } from "@/lib/client/auth-api";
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
  settings: "Settings",
  new: "New deployment",
};

/**
 * Workspace top bar. Wallet connect uses RainbowKit.
 * Account email comes from the server session (email OTP auth).
 */
export function AppTopbar() {
  const pathname = usePathname();
  const router = useRouter();
  const crumbs = pathname.split("/").filter(Boolean);
  const chainId = useChainId();
  const { isConnected } = useAccount();
  const { switchChain, isPending } = useSwitchChain();
  const {
    mainnetRiskAcknowledged,
    hydrated,
  } = useMainnetRiskAck();
  const [localError, setLocalError] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const enabledChains = getUiEnabledChains(
    hydrated ? mainnetRiskAcknowledged : false,
  );
  const current = getSupportedChain(chainId);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await fetchAuthMe();
      if (cancelled) return;
      if (result.ok) {
        setEmail(result.user.email);
      } else {
        setEmail(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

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

  const handleSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    await logoutAuth();
    setSigningOut(false);
    router.replace("/sign-in");
    router.refresh();
  }, [router, signingOut]);

  return (
    <header className="sticky top-0 z-20 border-b border-border/60 bg-background/90 shadow-sm md:bg-background/55 md:backdrop-blur-2xl md:backdrop-saturate-150">
      <div className="flex h-14 items-center gap-4 px-4 md:px-7">
        <SidebarTrigger className="size-8 text-muted-foreground hover:text-foreground" />
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden text-muted-foreground sm:inline">
            AvaCore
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
          {email ? (
            <span
              className="hidden max-w-[12rem] truncate text-xs text-muted-foreground lg:inline"
              title={email}
            >
              {email}
            </span>
          ) : null}

          <ThemeToggle />

          {isConnected ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Network"
                  disabled={isPending}
                  className="hidden h-8 items-center gap-2 rounded-full border bg-card/60 pl-1.5 pr-3 text-xs text-foreground transition-colors hover:bg-accent disabled:opacity-50 sm:inline-flex"
                >
                  <span
                    className={cn(
                      "inline-grid size-5 place-items-center rounded-full bg-primary/10 text-[8px] font-semibold text-primary ring-1 ring-inset ring-primary/20",
                    )}
                  >
                    {(current?.nativeCurrency.symbol ?? "?").slice(0, 3)}
                  </span>
                  <span className="max-w-[9rem] truncate">
                    {current?.name ?? "Unsupported"}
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
          ) : null}

          <div className="[&_button]:!h-8 [&_button]:!rounded-full [&_button]:!text-xs">
            <ConnectButton
              showBalance={false}
              chainStatus="none"
              accountStatus={{
                smallScreen: "avatar",
                largeScreen: "address",
              }}
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Account"
                className="grid size-8 place-items-center rounded-full border bg-card text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <User className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {email ? (
                <>
                  <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
                    {email}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem asChild>
                <Link href="/settings?tab=profile">
                  <User /> Profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings?tab=wallet">
                  <WalletIcon /> Wallet
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={signingOut}
                onSelect={(e) => {
                  e.preventDefault();
                  void handleSignOut();
                }}
              >
                <LogOut /> {signingOut ? "Signing out…" : "Sign out"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
