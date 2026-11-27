import { AppShell } from "@/components/app-shell";
import { DashboardPanel } from "@/components/dashboard-panel";

/**
 * Phase 6 — manage verified deployments for the connected wallet.
 */
export default function DashboardPage() {
  return (
    <AppShell phaseLabel="Avalanche · Dashboard">
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
        <section className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Your deployments
          </h1>
          <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Pause or unpause as owner, grab an integration pack, or archive a
            row locally. Archive never deletes the on-chain contract.
          </p>
        </section>

        <DashboardPanel />
      </main>
    </AppShell>
  );
}
