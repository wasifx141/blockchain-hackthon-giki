import { AppShell } from "@/components/app-shell";
import { DeployPanel } from "@/components/deploy-panel";

/**
 * Phase 6 — Compile artifacts + wallet deploy.
 */
export default function DeployPage() {
  return (
    <AppShell phaseLabel="Avalanche · Deploy">
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
        <section className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Compile and deploy
          </h1>
          <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Compile through{" "}
            <code className="rounded bg-zinc-200/70 px-1 font-mono text-xs dark:bg-zinc-800">
              POST /api/compile
            </code>
            , then send the creation transaction from your connected wallet.
            Prefer Fuji. Mainnet stays locked until you acknowledge the risks.
          </p>
        </section>

        <DeployPanel />
      </main>
    </AppShell>
  );
}
