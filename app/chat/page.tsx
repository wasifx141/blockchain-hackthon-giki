import { AppShell } from "@/components/app-shell";
import { ChatPanel } from "@/components/chat-panel";

/**
 * Phase 5 — AI contract generation chat.
 */
export default function ChatPage() {
  return (
    <AppShell phaseLabel="Avalanche · Generate">
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
        <section className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Generate a contract
          </h1>
          <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Describe what you need. The server validates and compiles before
            marking a draft ready. Your wallet still deploys on the next step —
            ChainPilot never holds a custodial key.
          </p>
        </section>

        <ChatPanel />
      </main>
    </AppShell>
  );
}
