"use client";

/**
 * Phase 5 — AI contract chat UI wired to POST /api/chat.
 * When readyToCompile, saves a deploy draft and offers /deploy handoff.
 */
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";

import {
  isChatApiError,
  postChat,
  type ChatCompileError,
  type ChatResponse,
} from "@/lib/client/chat-api";
import {
  consumePendingCompileError,
  getOrCreateChatSessionId,
  resetChatSessionId,
  saveDeployDraft,
} from "@/lib/client/deploy-draft";
import { getSupportedChain } from "@/lib/chains";

type UiMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
};

function newId(): string {
  return crypto.randomUUID();
}

function ReadyToCompileCard({ response }: { response: ChatResponse }) {
  const chain = getSupportedChain(response.chainId ?? -1);
  const chainLabel = chain
    ? `${chain.name} (chain ID ${chain.id})`
    : `chain ID ${response.chainId}`;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-100">
      <div className="flex flex-col gap-1">
        <p className="font-medium">Ready to compile</p>
        <p>
          <span className="font-mono">{response.contractName}</span>
          {" · "}
          {chainLabel}
        </p>
        {response.summary ? (
          <p className="leading-6 text-emerald-900/90 dark:text-emerald-100/90">
            {response.summary}
          </p>
        ) : null}
        {chain?.warning ? (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-950 dark:text-amber-100">
            {chain.warning}
          </p>
        ) : null}
      </div>
      <Link
        href="/deploy"
        className="inline-flex h-10 w-fit items-center justify-center rounded-md bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        Compile & Prepare Deployment
      </Link>
      {response.contractSource ? (
        <details className="mt-1">
          <summary className="cursor-pointer text-xs font-medium">
            Preview source
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-zinc-950/90 p-3 font-mono text-[11px] leading-5 text-zinc-100">
            {response.contractSource}
          </pre>
        </details>
      ) : null}
    </div>
  );
}

export function ChatPanel() {
  const [sessionId, setSessionId] = useState<string>("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<UiMessage[]>([
    {
      id: "welcome",
      role: "system",
      content:
        "Describe the contract you want on Avalanche Fuji (or mainnet if unlocked). ChainPilot asks only what it needs, then generates Ownable / Pausable / ReentrancyGuard Solidity ready for compile + wallet deploy.",
    },
  ]);
  const [latestReady, setLatestReady] = useState<ChatResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const pendingErrorHandled = useRef(false);

  useEffect(() => {
    setSessionId(getOrCreateChatSessionId());
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  // Auto-consume compile error saved from /deploy ("Fix in chat").
  useEffect(() => {
    if (!sessionId || pendingErrorHandled.current) {
      return;
    }
    const pending = consumePendingCompileError();
    if (!pending) {
      return;
    }
    pendingErrorHandled.current = true;
    void sendTurn(
      "Please fix the contract based on this compile error.",
      pending,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per session hydrate
  }, [sessionId]);

  async function sendTurn(message: string, compileError?: ChatCompileError) {
    if (!sessionId || !message.trim() || busy) {
      return;
    }

    const userText = message.trim();
    setError(null);
    setBusy(true);
    setLatestReady(null);
    setMessages((prev) => [
      ...prev,
      { id: newId(), role: "user", content: userText },
    ]);

    try {
      const response = await postChat({
        sessionId,
        message: userText,
        compileError,
      });

      setMessages((prev) => [
        ...prev,
        { id: newId(), role: "assistant", content: response.message },
      ]);

      if (
        response.readyToCompile &&
        response.contractSource &&
        response.contractName &&
        response.chainId !== undefined
      ) {
        saveDeployDraft({
          contractSource: response.contractSource,
          contractName: response.contractName,
          chainId: response.chainId,
          summary: response.summary,
          sessionId: response.sessionId,
        });
        setLatestReady(response);
      }
    } catch (err) {
      const messageText = isChatApiError(err)
        ? err.error
        : err instanceof Error
          ? err.message
          : "Chat request failed.";
      setError(messageText);
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: "system",
          content: `Error: ${messageText}`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const value = input;
    setInput("");
    startTransition(() => {
      void sendTurn(value);
    });
  }

  function handleNewSession() {
    const id = resetChatSessionId();
    setSessionId(id);
    setLatestReady(null);
    setError(null);
    setMessages([
      {
        id: newId(),
        role: "system",
        content: "New session started. Describe the contract you want.",
      },
    ]);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="truncate font-mono text-xs text-zinc-500">
          session {sessionId || "…"}
        </p>
        <button
          type="button"
          onClick={handleNewSession}
          className="text-xs font-medium text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-300"
        >
          New session
        </button>
      </div>

      <div className="flex max-h-[28rem] min-h-[18rem] flex-col gap-3 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={
              msg.role === "user"
                ? "ml-8 rounded-lg bg-zinc-900 px-3 py-2 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900"
                : msg.role === "assistant"
                  ? "mr-8 rounded-lg bg-zinc-100 px-3 py-2 text-sm text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
                  : "rounded-md border border-dashed border-zinc-300 px-3 py-2 text-xs text-zinc-500 dark:border-zinc-700"
            }
          >
            <p className="whitespace-pre-wrap leading-6">{msg.content}</p>
          </div>
        ))}
        {busy && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Generating…
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      {latestReady?.readyToCompile &&
        latestReady.contractName &&
        latestReady.chainId !== undefined && (
          <ReadyToCompileCard response={latestReady} />
        )}

      {error && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="chat-input">
          Message
        </label>
        <textarea
          id="chat-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          rows={3}
          placeholder="e.g. Fuji tip jar: public tip, owner withdraw, pause blocks deposits only"
          disabled={busy || !sessionId || isPending}
          className="min-h-[4.5rem] flex-1 resize-y rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-zinc-400 placeholder:text-zinc-400 focus:ring-2 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <button
          type="submit"
          disabled={busy || !sessionId || !input.trim() || isPending}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-md bg-zinc-900 px-5 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 sm:self-end"
        >
          {busy ? "Sending…" : "Send"}
        </button>
      </form>
    </div>
  );
}
