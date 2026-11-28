"use client";

/**
 * AI contract chat UI — POST /api/chat + Neon history when wallet is connected.
 * Transcript persists across workspace navigation; copy / edit / retry like ChatGPT.
 */
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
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
  Copy,
  Check,
  Pencil,
  RotateCcw,
} from "lucide-react";
import { useAccount } from "wagmi";

import { CodeBlock } from "@/components/app/code-block";
import { LogoMark } from "@/components/app/logo";
import { RequirementsPromptDialog } from "@/components/requirements-prompt-dialog";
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
  type ChatPriorMessage,
  type ChatResponse,
  type ChatSessionSummary,
} from "@/lib/client/chat-api";
import {
  type ChatUiMessage,
  clearChatTranscript,
  loadChatTranscript,
  saveChatTranscript,
} from "@/lib/client/chat-transcript";
import {
  consumePendingCompileError,
  consumePendingRequirements,
  formatRequirementsChatMessage,
  getOrCreateChatSessionId,
  resetChatSessionId,
  saveDeployDraft,
  setChatSessionId,
} from "@/lib/client/deploy-draft";
import { getSupportedChain } from "@/lib/chains";
import { cn } from "@/lib/utils";

type UiMessage = ChatUiMessage;

type SendTurnOptions = {
  compileError?: ChatCompileError;
  /** Messages to keep before this user turn (edit / retry). */
  priorUiMessages?: UiMessage[];
  /** When true, clear server lastContract for this rewrite. */
  dropLastContract?: boolean;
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

function toPriorMessages(messages: UiMessage[]): ChatPriorMessage[] {
  return messages
    .filter(
      (m): m is UiMessage & { role: "user" | "assistant" } =>
        m.role === "user" || m.role === "assistant",
    )
    .map((m) => ({ role: m.role, content: m.content }));
}

const suggestions = [
  {
    icon: Coins,
    label: "Tip jar",
    text: "ERC-20 tip jar on Fuji with owner withdraw and pause",
  },
  {
    icon: Image,
    label: "NFT pass",
    text: "NFT membership pass with max supply and royalties",
  },
  {
    icon: Users,
    label: "Payment split",
    text: "Split payments between 3 collaborators",
  },
  {
    icon: Lock,
    label: "Vesting",
    text: "Token vesting with a 12-month cliff",
  },
];

const WELCOME =
  "Describe the contract. I'll ask for supply, price, roles, and chain — then write Solidity. Networks: Fuji, Sepolia, Base Sepolia, Avalanche C-Chain.";

const INTERRUPTED =
  "The reply was interrupted when you left Chat. Retry to send that message again.";

function welcomeMessages(): UiMessage[] {
  return [{ id: "welcome", role: "system", content: WELCOME }];
}

function readInitialState(): {
  sessionId: string;
  messages: UiMessage[];
  latestReady: ChatResponse | null;
  input: string;
} {
  if (typeof window === "undefined") {
    return {
      sessionId: "",
      messages: welcomeMessages(),
      latestReady: null,
      input: "",
    };
  }
  const id = getOrCreateChatSessionId();
  const snap = loadChatTranscript(id);
  if (snap && snap.messages.length > 0) {
    let nextMessages = snap.messages;
    if (snap.pending) {
      const last = nextMessages[nextMessages.length - 1];
      const alreadyInterrupted =
        last?.role === "error" && last.content.includes("interrupted");
      if (!alreadyInterrupted) {
        nextMessages = [
          ...nextMessages,
          { id: newId(), role: "error", content: INTERRUPTED },
        ];
      }
      saveChatTranscript({
        sessionId: id,
        messages: nextMessages,
        latestReady: snap.latestReady,
        input: snap.input,
        pending: false,
      });
    }
    return {
      sessionId: id,
      messages: nextMessages,
      latestReady: snap.latestReady,
      input: snap.input,
    };
  }
  return {
    sessionId: id,
    messages: welcomeMessages(),
    latestReady: null,
    input: "",
  };
}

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

function MessageActionButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function CopyButton({
  text,
  disabled,
}: {
  text: string;
  disabled?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <MessageActionButton
      label={copied ? "Copied" : "Copy"}
      disabled={disabled}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? (
        <Check className="size-3.5 text-success" />
      ) : (
        <Copy className="size-3.5" />
      )}
    </MessageActionButton>
  );
}

export function ChatPanel() {
  const { address, isConnected } = useAccount();
  const [initial] = useState(readInitialState);
  const [sessionId, setSessionId] = useState<string>(initial.sessionId);
  const [input, setInput] = useState(initial.input);
  const [messages, setMessages] = useState<UiMessage[]>(initial.messages);
  const [latestReady, setLatestReady] = useState<ChatResponse | null>(
    initial.latestReady,
  );
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historySessions, setHistorySessions] = useState<ChatSessionSummary[]>(
    [],
  );
  const [historyBusyId, setHistoryBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [historySaveWarning, setHistorySaveWarning] = useState<string | null>(
    null,
  );
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const pendingErrorHandled = useRef(false);
  const pendingRequirementsHandled = useRef(false);
  const hydratedRef = useRef(false);
  const busyRef = useRef(false);
  const stateRef = useRef({
    sessionId: initial.sessionId,
    messages: initial.messages,
    latestReady: initial.latestReady,
    input: initial.input,
  });

  // Keep refs in sync for unmount / async saves.
  stateRef.current = { sessionId, messages, latestReady, input };
  busyRef.current = busy;

  const persistSnapshot = useCallback(
    (overrides?: {
      sessionId?: string;
      messages?: UiMessage[];
      latestReady?: ChatResponse | null;
      input?: string;
      pending?: boolean;
    }) => {
      const id = (overrides?.sessionId ?? stateRef.current.sessionId).trim();
      if (!id) return;
      saveChatTranscript({
        sessionId: id,
        messages: overrides?.messages ?? stateRef.current.messages,
        latestReady:
          overrides?.latestReady !== undefined
            ? overrides.latestReady
            : stateRef.current.latestReady,
        input: overrides?.input ?? stateRef.current.input,
        pending: overrides?.pending ?? busyRef.current,
      });
    },
    [],
  );

  // Mark hydrated after first paint so the persist effect can run.
  useEffect(() => {
    if (!sessionId) {
      const id = getOrCreateChatSessionId();
      setSessionId(id);
    }
    hydratedRef.current = true;
  }, [sessionId]);

  // Persist on every meaningful change after hydrate.
  useEffect(() => {
    if (!hydratedRef.current || !sessionId) return;
    persistSnapshot();
  }, [sessionId, messages, latestReady, input, busy, persistSnapshot]);

  // On unmount, mark pending if a request is in flight.
  useEffect(() => {
    return () => {
      if (busyRef.current && stateRef.current.sessionId) {
        persistSnapshot({ pending: true });
      }
    };
  }, [persistSnapshot]);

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

  const sendTurn = useCallback(
    async (message: string, options?: SendTurnOptions) => {
      const activeSession = stateRef.current.sessionId;
      if (!activeSession || !message.trim() || busyRef.current) {
        return;
      }

      const userText = message.trim();
      const priorUi = options?.priorUiMessages;
      const baseMessages =
        priorUi !== undefined ? priorUi : stateRef.current.messages;
      const prevReady = stateRef.current.latestReady;
      const readyStillInPrior =
        priorUi !== undefined &&
        prevReady !== null &&
        priorUi.some(
          (m) =>
            m.role === "assistant" && m.content === prevReady.message,
        );
      const keptReady =
        priorUi === undefined
          ? prevReady
          : readyStillInPrior
            ? prevReady
            : null;
      const dropLastContract =
        options?.dropLastContract === true ||
        (priorUi !== undefined && prevReady !== null && !readyStillInPrior);

      setEditingId(null);
      setBusy(true);
      busyRef.current = true;

      const nextMessages: UiMessage[] = [
        ...baseMessages,
        { id: newId(), role: "user", content: userText },
      ];

      setMessages(nextMessages);
      setLatestReady(keptReady);
      persistSnapshot({
        messages: nextMessages,
        latestReady: keptReady,
        pending: true,
      });

      // With a wallet: always sync the full kept transcript so History stays
      // complete (covers mid-chat connect, edit, and retry).
      const priorMessages =
        priorUi !== undefined
          ? toPriorMessages(priorUi)
          : address
            ? toPriorMessages(baseMessages)
            : undefined;

      try {
        setHistorySaveWarning(null);
        const response = await postChat({
          sessionId: activeSession,
          message: userText,
          compileError: options?.compileError,
          ...(address ? { walletAddress: address } : {}),
          ...(priorMessages !== undefined ? { priorMessages } : {}),
          ...(dropLastContract ? { dropLastContract: true } : {}),
        });

        // Ignore stale responses if the user switched sessions mid-flight.
        if (stateRef.current.sessionId !== activeSession) {
          return;
        }

        if (address && response.historySaved === false) {
          setHistorySaveWarning(
            "Reply ready, but History didn’t save. Check your connection and try again.",
          );
        }

        const withAssistant: UiMessage[] = [
          ...nextMessages,
          { id: newId(), role: "assistant", content: response.message },
        ];
        setMessages(withAssistant);

        let ready: ChatResponse | null = keptReady;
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
            ...(response.simulation ? { simulation: response.simulation } : {}),
            sessionId: response.sessionId,
          });
          ready = response;
          setLatestReady(response);
        } else {
          setLatestReady(keptReady);
        }

        persistSnapshot({
          messages: withAssistant,
          latestReady: ready,
          pending: false,
        });
      } catch (err) {
        if (stateRef.current.sessionId !== activeSession) {
          return;
        }
        const messageText = isChatApiError(err)
          ? err.error
          : err instanceof Error
            ? err.message
            : "Chat request failed.";
        const withError: UiMessage[] = [
          ...nextMessages,
          {
            id: newId(),
            role: "error",
            content: messageText,
          },
        ];
        setMessages(withError);
        setLatestReady(keptReady);
        persistSnapshot({
          messages: withError,
          latestReady: keptReady,
          pending: false,
        });
      } finally {
        if (stateRef.current.sessionId === activeSession) {
          setBusy(false);
          busyRef.current = false;
        }
      }
    },
    [address, persistSnapshot],
  );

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
    const chainLabel =
      typeof pending.chainId === "number"
        ? `chain ${pending.chainId}`
        : "the selected chain";
    void sendTurn(
      `I pasted a contract from outside ChainPilot and it failed to compile for ${chainLabel}. Fix it so I can deploy it. Keep the original behavior — names, prices, quantities, and functions — and explain what you changed.`,
      { compileError: pending },
    );
  }, [sessionId, sendTurn]);

  // Auto-consume requirements pasted from the dashboard LLM dialog.
  useEffect(() => {
    if (!sessionId || pendingRequirementsHandled.current) {
      return;
    }
    const pending = consumePendingRequirements();
    if (!pending) {
      return;
    }
    pendingRequirementsHandled.current = true;
    void sendTurn(formatRequirementsChatMessage(pending));
  }, [sessionId, sendTurn]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const value = input;
    setInput("");
    startTransition(() => {
      void sendTurn(value);
    });
  }

  function findPrecedingUserIndex(fromIndex: number): number {
    for (let i = fromIndex - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === "user") return i;
    }
    return -1;
  }

  function handleRetry(messageIndex: number) {
    if (busy) return;
    const target = messages[messageIndex];
    if (!target || (target.role !== "assistant" && target.role !== "error")) {
      return;
    }
    const userIndex = findPrecedingUserIndex(messageIndex);
    if (userIndex < 0) return;
    const userMsg = messages[userIndex];
    if (!userMsg) return;
    const prior = messages.slice(0, userIndex);
    void sendTurn(userMsg.content, {
      priorUiMessages: prior,
    });
  }

  function startEdit(msg: UiMessage) {
    if (busy || msg.role !== "user") return;
    setEditingId(msg.id);
    setEditDraft(msg.content);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditDraft("");
  }

  function submitEdit(messageIndex: number) {
    if (busy) return;
    const text = editDraft.trim();
    if (!text) return;
    const prior = messages.slice(0, messageIndex);
    setEditingId(null);
    setEditDraft("");
    void sendTurn(text, {
      priorUiMessages: prior,
    });
  }

  async function handleNewSession() {
    setLatestReady(null);
    setEditingId(null);
    setHistorySaveWarning(null);
    pendingErrorHandled.current = true;
    const oldId = sessionId;
    if (oldId) clearChatTranscript(oldId);

    let id: string;
    if (isConnected && address) {
      try {
        const session = await createChatSessionClient({
          walletAddress: address,
        });
        setChatSessionId(session.id);
        id = session.id;
        setSessionId(session.id);
      } catch (err) {
        const messageText = isChatApiError(err)
          ? err.error
          : err instanceof Error
            ? err.message
            : "Failed to create conversation.";
        id = resetChatSessionId();
        setSessionId(id);
        const msgs: UiMessage[] = [
          {
            id: newId(),
            role: "error",
            content: messageText,
          },
        ];
        setMessages(msgs);
        persistSnapshot({
          sessionId: id,
          messages: msgs,
          latestReady: null,
          input: "",
          pending: false,
        });
        setHistoryOpen(false);
        return;
      }
    } else {
      id = resetChatSessionId();
      setSessionId(id);
    }

    const msgs: UiMessage[] = [
      {
        id: newId(),
        role: "system",
        content:
          "New session. Tell me the contract you want. I'll ask quantity, price, and which chain before writing Solidity.",
      },
    ];
    setMessages(msgs);
    setInput("");
    persistSnapshot({
      sessionId: id,
      messages: msgs,
      latestReady: null,
      input: "",
      pending: false,
    });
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
      setEditingId(null);
      setHistorySaveWarning(null);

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

      let ready: ChatResponse | null = null;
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
          ...(detail.lastContract.simulation
            ? { simulation: detail.lastContract.simulation }
            : {}),
          sessionId: detail.id,
        });
        ready = {
          sessionId: detail.id,
          message: detail.messages.at(-1)?.content ?? "",
          readyToCompile: true,
          contractSource: detail.lastContract.contractSource,
          contractName: detail.lastContract.contractName,
          chainId: detail.lastContract.chainId,
          summary: detail.lastContract.summary,
          ...(detail.lastContract.simulation
            ? { simulation: detail.lastContract.simulation }
            : {}),
        };
        setLatestReady(ready);
      } else {
        setLatestReady(null);
      }

      setInput("");
      persistSnapshot({
        sessionId: detail.id,
        messages: restored,
        latestReady: ready,
        input: "",
        pending: false,
      });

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
      clearChatTranscript(summary.id);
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
  const lastInteractiveIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const r = messages[i]?.role;
      if (r === "user" || r === "assistant" || r === "error") return i;
    }
    return -1;
  })();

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
          <RequirementsPromptDialog
            triggerSize="sm"
            onSubmitToChat={(requirements) => {
              void sendTurn(formatRequirementsChatMessage(requirements));
            }}
          />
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
              <div className="mx-auto mt-8 grid max-w-md gap-2 sm:grid-cols-2">
                {suggestions.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => void sendTurn(s.text)}
                    disabled={busy || !sessionId}
                    className="flex items-center gap-3 rounded-2xl border glass px-4 py-3.5 text-left text-sm font-medium text-foreground shadow-soft transition-all hover:-translate-y-px hover:border-primary/30 disabled:opacity-50"
                  >
                    <s.icon className="size-4 shrink-0 text-primary" /> {s.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {!showEmptyHero
            ? messages.map((msg, index) => {
                const isLatest = index === lastInteractiveIndex;
                const actionsClass = cn(
                  "mt-1.5 flex items-center gap-0.5 transition-opacity",
                  isLatest
                    ? "opacity-100"
                    : "opacity-100 md:opacity-0 md:group-hover:opacity-100",
                );

                if (msg.role === "user") {
                  const isEditing = editingId === msg.id;
                  return (
                    <div
                      key={msg.id}
                      className="animate-fade-up group flex flex-col items-end"
                    >
                      {isEditing ? (
                        <div className="w-full max-w-[85%] space-y-2">
                          <textarea
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            rows={3}
                            className="w-full resize-y rounded-2xl border border-input bg-card px-4 py-3 text-sm text-foreground outline-none ring-ring focus:ring-2"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                e.preventDefault();
                                cancelEdit();
                              }
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                submitEdit(index);
                              }
                            }}
                          />
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={cancelEdit}
                              disabled={busy}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={busy || !editDraft.trim()}
                              onClick={() => submitEdit(index)}
                            >
                              Send
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-6 py-4 text-sm leading-relaxed text-primary-foreground shadow-button">
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          </div>
                          <div className={actionsClass}>
                            <CopyButton text={msg.content} disabled={busy} />
                            <MessageActionButton
                              label="Edit"
                              disabled={busy}
                              onClick={() => startEdit(msg)}
                            >
                              <Pencil className="size-3.5" />
                            </MessageActionButton>
                          </div>
                        </>
                      )}
                    </div>
                  );
                }

                if (msg.role === "assistant") {
                  return (
                    <div
                      key={msg.id}
                      className="animate-fade-up group flex gap-4"
                    >
                      <LogoMark className="size-7 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                          {msg.content}
                        </p>
                        <div className={actionsClass}>
                          <CopyButton text={msg.content} disabled={busy} />
                          <MessageActionButton
                            label="Retry"
                            disabled={busy}
                            onClick={() => handleRetry(index)}
                          >
                            <RotateCcw className="size-3.5" />
                          </MessageActionButton>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (msg.role === "error") {
                  return (
                    <div
                      key={msg.id}
                      className="animate-fade-up group rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3"
                      role="alert"
                    >
                      <p className="text-sm text-destructive">{msg.content}</p>
                      <div className={cn(actionsClass, "opacity-100")}>
                        <MessageActionButton
                          label="Retry"
                          disabled={busy}
                          onClick={() => handleRetry(index)}
                        >
                          <RotateCcw className="size-3.5" />
                        </MessageActionButton>
                        <span className="ml-1 text-xs text-muted-foreground">
                          Retry
                        </span>
                      </div>
                    </div>
                  );
                }

                // system — welcome / session notes (no actions)
                return (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-dashed border-border px-4 py-3 text-xs text-muted-foreground"
                  >
                    {msg.content}
                  </div>
                );
              })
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

          {historySaveWarning ? (
            <p className="text-sm text-warning" role="status">
              {historySaveWarning}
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
