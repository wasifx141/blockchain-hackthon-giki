import { AppShell } from "@/components/app-shell";
import { DeployPanel } from "@/components/deploy-panel";

/**
 * Phase 5 — Gated compile, preflight, wallet deploy, and post-deploy verify.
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
            , pass every safety gate, then deploy from your wallet. Success only
            after receipt, getCode, and owner() checks. Prefer Fuji; mainnet stays
            locked until you acknowledge the risks.
          </p>
        </section>

        <DeployPanel />
      </main>
    </AppShell>
  );
}
