"use client";

/**
 * AI contract chat UI — POST /api/chat + Neon history when wallet is connected.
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
  ArrowUp,
  Plus,
  History,
  Coins,
  Image,
  Users,
  Lock,
  Rocket,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useAccount } from "wagmi";

import { CodeBlock } from "@/components/app/code-block";
import { LogoMark } from "@/components/app/logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  createChatSessionClient,
  deleteChatSessionClient,
  fetchChatSession,
  fetchChatSessions,
  isChatApiError,
  postChat,
  type ChatCompileError,
  type ChatResponse,
  type ChatSessionSummary,
} from "@/lib/client/chat-api";
import {
  consumePendingCompileError,
  getOrCreateChatSessionId,
  resetChatSessionId,
  saveDeployDraft,
  setChatSessionId,
} from "@/lib/client/deploy-draft";
import { getSupportedChain } from "@/lib/chains";
import { cn } from "@/lib/utils";

type UiMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
};

function newId(): string {
  return crypto.randomUUID();
}

function formatRelativeTime(ts: number): string {
  const delta = Date.now() - ts;
  const mins = Math.floor(delta / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(ts).toLocaleDateString();
}

const suggestions = [
  { icon: Coins, text: "ERC-20 tip jar on Fuji with owner withdraw and pause" },
  { icon: Image, text: "NFT membership pass with max supply and royalties" },
  { icon: Users, text: "Split payments between 3 collaborators" },
  { icon: Lock, text: "Token vesting with a 12-month cliff" },
];

const WELCOME =
  "Describe the contract you want on Avalanche Fuji (or mainnet if unlocked). ChainPilot asks only what it needs, then generates Ownable / Pausable / ReentrancyGuard Solidity ready for compile + wallet deploy.";

function ReadyToCompileCard({ response }: { response: ChatResponse }) {
  const chain = getSupportedChain(response.chainId ?? -1);
  const chainLabel = chain
    ? `${chain.name} (chain ID ${chain.id})`
    : `chain ID ${response.chainId}`;

  return (
    <div className="rounded-2xl border glass p-6 shadow-soft">
      <div className="flex items-center gap-3 text-sm font-semibold text-foreground">
        <ShieldCheck className="size-4 text-success" /> Ready to compile
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        <span className="font-mono text-foreground">{response.contractName}</span>
        {" · "}
        {chainLabel}
      </p>
      {response.summary ? (
        <p className="mt-2 text-sm leading-relaxed text-foreground">
          {response.summary}
        </p>
      ) : null}
      {chain?.warning ? (
        <p className="mt-3 rounded-xl border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
          {chain.warning}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3">
        <Button size="sm" className="shadow-button" asChild>
          <Link href="/deploy">
            <Rocket /> Compile &amp; Prepare Deployment
          </Link>
        </Button>
      </div>
      {response.contractSource ? (
        <div className="mt-4">
          <CodeBlock
            code={response.contractSource}
            filename={`${response.contractName ?? "Contract"}.sol`}
          />
        </div>
      ) : null}
    </div>
  );
}

export function ChatPanel() {
  const { address, isConnected } = useAccount();
  const [sessionId, setSessionId] = useState<string>("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<UiMessage[]>([
    {
      id: "welcome",
      role: "system",
      content: WELCOME,
    },
  ]);
  const [latestReady, setLatestReady] = useState<ChatResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historySessions, setHistorySessions] = useState<ChatSessionSummary[]>(
    [],
  );
  const [historyBusyId, setHistoryBusyId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const pendingErrorHandled = useRef(false);

  useEffect(() => {
    setSessionId(getOrCreateChatSessionId());
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  // Load history when the sheet opens (wallet required).
  useEffect(() => {
    if (!historyOpen) return;
    if (!isConnected || !address) {
      setHistorySessions([]);
      setHistoryError(null);
      setHistoryLoading(false);
      return;
    }

    const controller = new AbortController();
    setHistoryLoading(true);
    setHistoryError(null);

    void (async () => {
      try {
        const sessions = await fetchChatSessions(
          { walletAddress: address },
          { signal: controller.signal },
        );
        setHistorySessions(sessions);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setHistoryError(
          isChatApiError(err)
            ? err.error
            : err instanceof Error
              ? err.message
              : "Failed to load history.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setHistoryLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [historyOpen, isConnected, address]);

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
        ...(address ? { walletAddress: address } : {}),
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

  async function handleNewSession() {
    setLatestReady(null);
    setError(null);
    pendingErrorHandled.current = true;

    if (isConnected && address) {
      try {
        const session = await createChatSessionClient({
          walletAddress: address,
        });
        setChatSessionId(session.id);
        setSessionId(session.id);
      } catch (err) {
        const messageText = isChatApiError(err)
          ? err.error
          : err instanceof Error
            ? err.message
            : "Failed to create conversation.";
        setError(messageText);
        const id = resetChatSessionId();
        setSessionId(id);
      }
    } else {
      const id = resetChatSessionId();
      setSessionId(id);
    }

    setMessages([
      {
        id: newId(),
        role: "system",
        content: "New session started. Describe the contract you want.",
      },
    ]);
    setHistoryOpen(false);
  }

  async function handleSelectSession(summary: ChatSessionSummary) {
    if (!address || historyBusyId) return;
    setHistoryBusyId(summary.id);
    setHistoryError(null);
    try {
      const detail = await fetchChatSession({
        sessionId: summary.id,
        walletAddress: address,
      });

      setChatSessionId(detail.id);
      setSessionId(detail.id);
      pendingErrorHandled.current = true;
      setError(null);

      const restored: UiMessage[] =
        detail.messages.length > 0
          ? detail.messages.map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
            }))
          : [
              {
                id: newId(),
                role: "system",
                content: "Empty conversation. Describe the contract you want.",
              },
            ];
      setMessages(restored);

      if (
        detail.lastContract?.contractSource &&
        detail.lastContract.contractName &&
        detail.lastContract.chainId !== undefined
      ) {
        saveDeployDraft({
          contractSource: detail.lastContract.contractSource,
          contractName: detail.lastContract.contractName,
          chainId: detail.lastContract.chainId,
          summary: detail.lastContract.summary,
          sessionId: detail.id,
        });
        setLatestReady({
          sessionId: detail.id,
          message: detail.messages.at(-1)?.content ?? "",
          readyToCompile: true,
          contractSource: detail.lastContract.contractSource,
          contractName: detail.lastContract.contractName,
          chainId: detail.lastContract.chainId,
          summary: detail.lastContract.summary,
        });
      } else {
        setLatestReady(null);
      }

      setHistoryOpen(false);
    } catch (err) {
      setHistoryError(
        isChatApiError(err)
          ? err.error
          : err instanceof Error
            ? err.message
            : "Failed to open conversation.",
      );
    } finally {
      setHistoryBusyId(null);
    }
  }

  async function handleDeleteSession(summary: ChatSessionSummary) {
    if (!address || historyBusyId) return;
    setHistoryBusyId(summary.id);
    setHistoryError(null);
    try {
      await deleteChatSessionClient({
        sessionId: summary.id,
        walletAddress: address,
      });
      setHistorySessions((prev) => prev.filter((s) => s.id !== summary.id));
      if (sessionId === summary.id) {
        await handleNewSession();
      }
    } catch (err) {
      setHistoryError(
        isChatApiError(err)
          ? err.error
          : err instanceof Error
            ? err.message
            : "Failed to delete conversation.",
      );
    } finally {
      setHistoryBusyId(null);
    }
  }

  const showEmptyHero =
    messages.length <= 1 && messages[0]?.role === "system" && !busy;

  return (
    <div className="flex h-[calc(100svh-3.5rem)] flex-col">
      <div className="flex items-center justify-between gap-3 px-6 py-3 md:px-8">
        <p className="truncate text-sm font-medium text-foreground">
          Generate a contract
          <span className="ml-3 font-mono text-[11px] font-normal text-muted-foreground">
            {sessionId ? `${sessionId.slice(0, 8)}…` : "…"}
          </span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="sm">
                <History /> History
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="glass w-80 border-l p-0">
              <SheetHeader className="p-6 pb-2">
                <SheetTitle>Conversations</SheetTitle>
              </SheetHeader>

              {!isConnected || !address ? (
                <p className="px-6 py-4 text-sm text-muted-foreground">
                  Connect your wallet to view and restore saved chat history.
                </p>
              ) : historyLoading ? (
                <p className="px-6 py-4 text-sm text-muted-foreground">
                  Loading…
                </p>
              ) : historyError ? (
                <p className="px-6 py-4 text-sm text-destructive" role="alert">
                  {historyError}
                </p>
              ) : historySessions.length === 0 ? (
                <p className="px-6 py-4 text-sm text-muted-foreground">
                  No saved conversations yet. Send a message to start one.
                </p>
              ) : (
                <ul className="space-y-1 px-3 pb-6">
                  {historySessions.map((c) => (
                    <li key={c.id} className="group relative">
                      <button
                        type="button"
                        disabled={historyBusyId === c.id}
                        onClick={() => void handleSelectSession(c)}
                        className={cn(
                          "w-full rounded-xl px-4 py-3.5 pr-10 text-left transition-colors hover:bg-accent",
                          sessionId === c.id && "bg-accent/70",
                          historyBusyId === c.id && "opacity-60",
                        )}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate text-sm font-medium text-foreground">
                            {c.title}
                          </span>
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {formatRelativeTime(c.updatedAt)}
                          </span>
                        </div>
                        {c.preview ? (
                          <span className="block truncate text-xs text-muted-foreground">
                            {c.preview}
                          </span>
                        ) : null}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${c.title}`}
                        disabled={!!historyBusyId}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteSession(c);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 disabled:opacity-40"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </SheetContent>
          </Sheet>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleNewSession()}
            disabled={busy}
          >
            <Plus /> New chat
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-11 px-6 py-8 md:px-8">
          {showEmptyHero ? (
            <div className="animate-fade-up pt-8 text-center">
              <LogoMark className="mx-auto size-12" />
              <h1 className="mt-6 font-display text-4xl leading-none text-foreground sm:text-5xl">
                What do you want to build on-chain?
              </h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                {messages[0]?.content}
              </p>
              <div className="mx-auto mt-8 grid max-w-xl gap-3 sm:grid-cols-2">
                {suggestions.map((s) => (
                  <button
                    key={s.text}
                    type="button"
                    onClick={() => void sendTurn(s.text)}
                    disabled={busy || !sessionId}
                    className="flex items-center gap-4 rounded-2xl border glass p-5 text-left text-sm text-foreground shadow-soft transition-all hover:-translate-y-px hover:border-primary/30 disabled:opacity-50"
                  >
                    <s.icon className="size-4 shrink-0 text-primary" /> {s.text}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {!showEmptyHero
            ? messages.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="animate-fade-up flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-6 py-4 text-sm leading-relaxed text-primary-foreground shadow-button">
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </div>
                ) : msg.role === "assistant" ? (
                  <div key={msg.id} className="animate-fade-up flex gap-4">
                    <LogoMark className="size-7" />
                    <div className="min-w-0 flex-1 space-y-4">
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-dashed border-border px-4 py-3 text-xs text-muted-foreground"
                  >
                    {msg.content}
                  </div>
                ),
              )
            : null}

          {busy ? (
            <div className="flex gap-4" aria-live="polite">
              <LogoMark className="size-7" />
              <div className="flex items-center gap-1.5 rounded-2xl bg-muted px-6 py-4">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="animate-blink size-1.5 rounded-full bg-muted-foreground"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {latestReady?.readyToCompile &&
          latestReady.contractName &&
          latestReady.chainId !== undefined ? (
            <ReadyToCompileCard response={latestReady} />
          ) : null}

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <div ref={bottomRef} />
        </div>
      </div>

      <div className="border-t border-border/60 bg-background/80 px-6 py-4 backdrop-blur-xl md:px-8">
        <form
          onSubmit={handleSubmit}
          className="mx-auto flex max-w-3xl items-end gap-3"
        >
          <label className="sr-only" htmlFor="chat-input">
            Message
          </label>
          <textarea
            id="chat-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            rows={2}
            placeholder="Describe the contract you want…"
            disabled={busy || !sessionId || isPending}
            className="min-h-[3rem] flex-1 resize-none rounded-2xl border border-input bg-card/60 px-4 py-3 text-sm text-foreground outline-none ring-ring placeholder:text-muted-foreground focus:ring-2 disabled:opacity-50"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (input.trim() && !busy && sessionId) {
                  const value = input;
                  setInput("");
                  startTransition(() => {
                    void sendTurn(value);
                  });
                }
              }
            }}
          />
          <Button
            type="submit"
            size="icon"
            disabled={busy || !sessionId || !input.trim() || isPending}
            className="size-11 shrink-0 rounded-full bg-gradient-primary shadow-button"
          >
            <ArrowUp className="size-4" />
            <span className="sr-only">{busy ? "Sending…" : "Send"}</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
