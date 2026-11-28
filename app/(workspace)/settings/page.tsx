"use client";

import type { ReactNode } from "react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  Check,
  Unplug,
  ShieldCheck,
  Wallet,
  Eye,
  Link2,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { useAccount, useChainId, useDisconnect } from "wagmi";

import { OwnerChecker } from "@/components/owner-checker";
import { PageHeader } from "@/components/app/page-header";
import { SettingsMcpPanel } from "@/components/settings-mcp-panel";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getSupportedChain, isSupportedChain } from "@/lib/chains";
import {
  clearDummyAuthSession,
  getDummyAuthSession,
  setDummyAuthSession,
} from "@/lib/dummy-auth";
import { shortAddress } from "@/lib/format";
import { cn } from "@/lib/utils";

function Panel({
  title,
  description,
  children,
  footer,
  className,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border glass shadow-soft animate-fade-up",
        className,
      )}
    >
      <div className="border-b px-8 py-6">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <div className="p-8">{children}</div>
      {footer ? (
        <div className="flex justify-end gap-3 border-t bg-muted/30 px-8 py-4">
          {footer}
        </div>
      ) : null}
    </section>
  );
}

function initialsFromName(name: string, email: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0]!.length > 0) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  if (email.trim().length > 0) {
    return email.trim().slice(0, 2).toUpperCase();
  }
  return "CP";
}

type SettingsTab = "profile" | "wallet" | "verify" | "mcp";

function parseTab(value: string | null): SettingsTab {
  if (value === "wallet") return "wallet";
  if (value === "verify") return "verify";
  if (value === "mcp") return "mcp";
  return "profile";
}

function SettingsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = parseTab(searchParams.get("tab"));

  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { disconnect, isPending: isDisconnecting } = useDisconnect();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  useEffect(() => {
    const session = getDummyAuthSession();
    if (session) {
      setName(session.name ?? "");
      setEmail(session.email ?? "");
    }
    setHydrated(true);
  }, []);

  const initials = useMemo(
    () => initialsFromName(name, email),
    [name, email],
  );

  const currentChain = getSupportedChain(chainId);
  const chainLabel = currentChain
    ? currentChain.name
    : isSupportedChain(chainId)
      ? `Chain ${chainId}`
      : chainId
        ? `Chain ${chainId} (unsupported)`
        : null;

  const setTab = (next: string) => {
    const value = parseTab(next);
    const params = new URLSearchParams(searchParams.toString());
    if (value === "profile") {
      params.delete("tab");
    } else {
      params.set("tab", value);
    }
    const qs = params.toString();
    router.replace(qs ? `/settings?${qs}` : "/settings", { scroll: false });
  };

  const saveProfile = () => {
    const trimmedEmail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      toast.error("Enter a valid email address.");
      return;
    }
    setSaving(true);
    const existing = getDummyAuthSession();
    setDummyAuthSession({
      email: trimmedEmail,
      name: name.trim() || undefined,
      signedInAt: existing?.signedInAt ?? new Date().toISOString(),
    });
    toast.success("Profile saved");
    setSaving(false);
  };

  const deleteAccount = () => {
    // TODO: Gate behind email verification before permanent delete
    clearDummyAuthSession();
    toast.success("Account cleared");
    router.push("/sign-in");
  };

  const confirmDisconnect = () => {
    disconnect(undefined, {
      onSuccess: () => {
        setDisconnectOpen(false);
        toast.success("Wallet disconnected");
      },
      onError: (err) => {
        toast.error(err.message || "Could not disconnect wallet");
      },
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-11">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Manage your profile, wallet, ownership checks, and Cursor MCP API keys."
      />

      <Tabs value={tab} onValueChange={setTab} className="space-y-8">
        <TabsList className="h-auto">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="wallet">Wallet</TabsTrigger>
          <TabsTrigger value="verify">Verify</TabsTrigger>
          <TabsTrigger value="mcp">MCP</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="space-y-8">
          <Panel
            title="Profile"
            description="How you appear across ChainPilot. Email verification for changes and account deletion will arrive in a later update."
            footer={
              <Button
                className="shadow-button"
                onClick={saveProfile}
                disabled={!hydrated || saving}
              >
                {saving ? "Saving…" : "Save changes"}
              </Button>
            }
          >
            <div className="flex items-center gap-5">
              <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-lg font-semibold text-primary ring-1 ring-primary/15">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {name.trim() || "Your name"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {email.trim() || "Add an email to secure your account"}
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="settings-name">Full name</Label>
                <Input
                  id="settings-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  disabled={!hydrated}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-email">Email</Label>
                <Input
                  id="settings-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  disabled={!hydrated}
                />
              </div>
            </div>
          </Panel>

          <Panel
            title="Danger zone"
            description="Irreversible actions for this account. Verification will be required before delete ships."
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Deleting your account clears local sign-in data. Deployed
                contracts stay on-chain.
              </p>
              <Button
                variant="outline"
                className="shrink-0 border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive"
                onClick={deleteAccount}
              >
                Delete account
              </Button>
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="wallet" className="space-y-8">
          <Panel
            title="Connected wallet"
            description="This wallet signs deployments and is used when you verify contract ownership. Switch networks from the top bar."
          >
            {isConnected && address ? (
              <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary ring-1 ring-primary/15">
                      <Wallet className="size-5" />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-sm font-medium text-foreground">
                          {shortAddress(address)}
                        </p>
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-medium text-primary">
                          <Check className="size-3" /> Connected
                        </span>
                      </div>
                      <p className="break-all font-mono text-xs text-muted-foreground">
                        {address}
                      </p>
                      {chainLabel ? (
                        <p className="pt-1 text-xs text-muted-foreground">
                          Network · {chainLabel}
                          <span className="text-muted-foreground/70">
                            {" "}
                            · ID {chainId}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <AlertDialog
                    open={disconnectOpen}
                    onOpenChange={setDisconnectOpen}
                  >
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="outline"
                        className="shrink-0 border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive"
                      >
                        <Unplug className="size-3.5" />
                        Disconnect
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="sm:rounded-2xl">
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          Disconnect this wallet?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="space-y-3 text-left">
                          <span className="block">
                            ChainPilot will stop using{" "}
                            <span className="font-mono text-foreground">
                              {shortAddress(address)}
                            </span>{" "}
                            for signing and ownership checks until you connect
                            again.
                          </span>
                          <span className="block">
                            This does not affect contracts already deployed on
                            chain. You can reconnect any time from Settings or
                            the top bar.
                          </span>
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDisconnecting}>
                          Keep connected
                        </AlertDialogCancel>
                        <AlertDialogAction
                          disabled={isDisconnecting}
                          onClick={(e) => {
                            e.preventDefault();
                            confirmDisconnect();
                          }}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          {isDisconnecting
                            ? "Disconnecting…"
                            : "Disconnect wallet"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>

                <div className="rounded-xl border bg-background/50 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                  Disconnecting only ends this browser session with your wallet.
                  Private keys never leave your wallet extension or device.
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-start gap-4 rounded-xl border border-dashed bg-background/50 px-5 py-6">
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-foreground">
                    No wallet connected
                  </p>
                  <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                    Connect a wallet to sign deployments and run ownership
                    verification on the Verify tab.
                  </p>
                </div>
                <ConnectButton
                  showBalance={false}
                  chainStatus="none"
                  accountStatus="address"
                />
              </div>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="verify" className="space-y-8">
          <Panel
            title="What is ownership verification?"
            description="A read-only check that confirms you control a deployed contract — before you treat it as yours in ChainPilot."
          >
            <div className="space-y-6">
              <p className="text-sm leading-relaxed text-muted-foreground">
                After you deploy an Ownable contract (like SimpleVault), the
                chain stores an{" "}
                <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
                  owner()
                </code>{" "}
                address. Verification reads that value on your current network
                and compares it to the wallet you have connected. Nothing is
                signed and no gas is spent.
              </p>

              <ul className="grid gap-4 sm:grid-cols-3">
                {(
                  [
                    {
                      icon: Eye,
                      title: "Read-only",
                      body: "We only call owner() — no transactions, no approvals.",
                    },
                    {
                      icon: Link2,
                      title: "Same network",
                      body: "The contract must live on the network selected in the top bar.",
                    },
                    {
                      icon: Lock,
                      title: "Match your key",
                      body: "A match means this wallet is the on-chain owner of that address.",
                    },
                  ] as const
                ).map((item) => (
                  <li
                    key={item.title}
                    className="rounded-xl border bg-background/60 p-4"
                  >
                    <span className="grid size-9 place-items-center rounded-lg bg-primary-soft text-primary ring-1 ring-primary/15">
                      <item.icon className="size-4" />
                    </span>
                    <p className="mt-3 text-sm font-medium text-foreground">
                      {item.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </li>
                ))}
              </ul>

              {!isConnected ? (
                <div className="flex flex-col gap-3 rounded-xl border border-dashed bg-background/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted-foreground">
                    Connect a wallet first so we can compare{" "}
                    <code className="font-mono text-xs">owner()</code> to your
                    address.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => setTab("wallet")}
                  >
                    <Wallet className="size-3.5" />
                    Go to Wallet
                  </Button>
                </div>
              ) : null}
            </div>
          </Panel>

          <Panel
            title="Check a contract"
            description="Paste a deployed contract address on your current network."
          >
            <div className="mb-5 flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-3.5 text-primary" />
              {isConnected && address ? (
                <span>
                  Comparing against{" "}
                  <span className="font-mono text-foreground">
                    {shortAddress(address)}
                  </span>
                  {chainLabel ? ` on ${chainLabel}` : null}
                </span>
              ) : (
                <span>Waiting for a connected wallet</span>
              )}
            </div>
            <OwnerChecker />
          </Panel>
        </TabsContent>

        <TabsContent value="mcp" className="space-y-8">
          <SettingsMcpPanel Panel={Panel} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/**
 * Settings — Profile, Wallet, Verify, and MCP tabs.
 * Profile persists via demo auth; email verification comes later.
 * MCP keys are shown in full only once in React state.
 */
export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-11">
          <PageHeader
            eyebrow="Workspace"
            title="Settings"
            description="Manage your profile, wallet, ownership checks, and Cursor MCP API keys."
          />
          <div className="h-64 animate-pulse rounded-2xl border glass" />
        </div>
      }
    >
      <SettingsPageContent />
    </Suspense>
  );
}
