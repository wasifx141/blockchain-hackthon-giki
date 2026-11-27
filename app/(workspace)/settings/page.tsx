"use client";

import type { ReactNode } from "react";
import { Copy, Plus, KeyRound, Trash2, Check } from "lucide-react";
import { toast } from "sonner";
import { useAccount } from "wagmi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/app/page-header";
import { ChainIcon } from "@/components/app/chain-icon";
import { shortAddress, type ChainId } from "@/lib/mock-data";

function Panel({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border glass shadow-soft">
      <div className="border-b px-8 py-6">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="p-8">{children}</div>
      {footer && (
        <div className="flex justify-end border-t bg-muted/30 px-8 py-4">
          {footer}
        </div>
      )}
    </section>
  );
}

const save = () => toast.success("Changes saved");

const FAKE_WALLETS: { n: string; a: string; c: ChainId; primary: boolean }[] = [
  { n: "MetaMask", a: "0x7aF3…19bE", c: "base", primary: true },
  { n: "Coinbase Wallet", a: "0x91Fd…c3A0", c: "arbitrum", primary: false },
];

/**
 * Settings — mostly dummy UI with TODOs for backends.
 * Wallets tab shows the real wagmi address when connected.
 */
export default function SettingsPage() {
  const { address, isConnected } = useAccount();

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-11">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Manage your account and workspace preferences."
      />
      <Tabs defaultValue="profile" className="space-y-8">
        <TabsList className="h-auto flex-wrap">
          {["profile", "wallets", "api", "notifications", "billing"].map(
            (t) => (
              <TabsTrigger key={t} value={t} className="capitalize">
                {t === "api" ? "API keys" : t}
              </TabsTrigger>
            ),
          )}
        </TabsList>

        <TabsContent value="profile" className="space-y-8">
          {/* TODO: Persist profile to real user/workspace API */}
          <Panel
            title="Profile"
            description="How you appear across ChainPilot."
            footer={
              <Button className="shadow-button" onClick={save}>
                Save changes
              </Button>
            }
          >
            <div className="flex items-center gap-6">
              <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-lg font-semibold text-primary ring-1 ring-primary/15">
                AR
              </span>
              <Button variant="outline" size="sm">
                Change avatar
              </Button>
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="fn">Full name</Label>
                <Input id="fn" defaultValue="Aisha Rahman" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="em">Email</Label>
                <Input id="em" type="email" defaultValue="aisha@lumenstudio.xyz" />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="ws">Workspace name</Label>
                <Input id="ws" defaultValue="Lumen Studio" />
              </div>
            </div>
          </Panel>
          <Panel
            title="Danger zone"
            description="Irreversible actions for this workspace."
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Deleting your workspace doesn&apos;t remove deployed contracts
                from the chain.
              </p>
              <Button
                variant="outline"
                className="shrink-0 border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive"
                onClick={() =>
                  toast.message("TODO: Wire workspace delete API")
                }
              >
                Delete workspace
              </Button>
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="wallets">
          <Panel
            title="Connected wallets"
            description="Wallets that can sign deployments."
            footer={
              <Button
                variant="outline"
                onClick={() =>
                  toast.message("TODO: Multi-wallet linking is not wired yet")
                }
              >
                <Plus /> Add wallet
              </Button>
            }
          >
            <ul className="divide-y">
              {isConnected && address && (
                <li className="flex items-center gap-4 py-4 first:pt-0">
                  <ChainIcon chain="avalanche" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">
                      Connected wallet
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {shortAddress(address)}
                    </p>
                    <p className="mt-0.5 break-all font-mono text-[10px] text-muted-foreground">
                      {address}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-0.5 text-xs font-medium text-primary">
                    <Check className="size-3" /> Live
                  </span>
                </li>
              )}
              {FAKE_WALLETS.map((w) => (
                <li
                  key={w.a}
                  className="flex items-center gap-4 py-4 first:pt-0 last:pb-0"
                >
                  <ChainIcon chain={w.c} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{w.n}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {w.a}
                    </p>
                  </div>
                  {w.primary ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-0.5 text-xs font-medium text-primary">
                      <Check className="size-3" /> Default
                    </span>
                  ) : (
                    <Button variant="ghost" size="sm">
                      Make default
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="api">
          {/* TODO: Create / revoke API keys via backend */}
          <Panel
            title="API keys"
            description="Use these to read deployments from your own backend."
            footer={
              <Button
                className="shadow-button"
                onClick={() => toast.success("New key created")}
              >
                <Plus /> Create key
              </Button>
            }
          >
            <ul className="space-y-4">
              {[
                { n: "Production", k: "cp_live_••••••••••••4f2a", used: "2 hours ago" },
                { n: "Staging", k: "cp_test_••••••••••••a91c", used: "3 days ago" },
              ].map((k) => (
                <li
                  key={k.n}
                  className="flex items-center gap-4 rounded-2xl border bg-background p-4"
                >
                  <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{k.n}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {k.k} · last used {k.used}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Copy key"
                    onClick={() => toast("Key copied")}
                  >
                    <Copy />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Revoke key"
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="notifications">
          {/* TODO: Persist notification prefs */}
          <Panel
            title="Notifications"
            description="Choose what we email you about."
            footer={
              <Button className="shadow-button" onClick={save}>
                Save preferences
              </Button>
            }
          >
            <div className="divide-y">
              {(
                [
                  ["Deployment finished", "When a contract goes live or fails.", true],
                  ["Contract paused", "When any signer pauses a contract.", true],
                  ["Unusual activity", "Spikes in transactions or large transfers.", true],
                  ["Product updates", "New chains, templates and features.", false],
                ] as const
              ).map(([t, d, on]) => (
                <div
                  key={t}
                  className="flex items-center justify-between gap-6 py-5 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-medium text-foreground">{t}</p>
                    <p className="text-xs text-muted-foreground">{d}</p>
                  </div>
                  <Switch defaultChecked={on} aria-label={t} />
                </div>
              ))}
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="billing">
          {/* TODO: Connect Stripe / billing provider */}
          <Panel title="Plan" description="You're on the Pro trial.">
            <div className="grid gap-6 sm:grid-cols-3">
              {(
                [
                  ["Mainnet deploys", "18 / 25", 72],
                  ["AI messages", "412 / 2,000", 21],
                  ["Team seats", "3 / 5", 60],
                ] as const
              ).map(([l, v, p]) => (
                <div key={l} className="rounded-2xl border bg-background p-6">
                  <p className="text-xs text-muted-foreground">{l}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                    {v}
                  </p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-gradient-primary"
                      style={{ width: `${p}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-col gap-6 rounded-xl bg-ink p-7 text-ink-foreground sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold">Pro · $49/month</p>
                <p className="text-sm text-ink-muted">
                  Unlimited mainnet deploys, priority audits, 10 seats.
                </p>
              </div>
              <Button
                className="bg-gradient-primary shadow-button"
                onClick={() => toast.message("TODO: Billing checkout")}
              >
                Upgrade now
              </Button>
            </div>
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  );
}
