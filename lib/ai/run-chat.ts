/**
 * Chat orchestrator: LLM JSON → safety gates → structured ChatResponse.
 *
 * Before readyToCompile=true:
 *   1) supported chain
 *   2) validateSource
 *   3) runCompilePipeline (quality gate; frontend still recompiles for deploy)
 * On gate failure: one correction LLM call, then re-gate once.
 */

import { buildSystemPrompt } from "@/lib/ai/build-system-prompt";
import {
  AiClientError,
  chatCompletion,
} from "@/lib/ai/openai-compatible";
import { parseModelChatJson } from "@/lib/ai/parse-model-json";
import { getChatSessionStore } from "@/lib/ai/session-store";
import type {
  ChatCompileError,
  ChatRequest,
  ChatResponse,
  ModelChatJson,
  ProviderMessage,
  SessionContractSnapshot,
} from "@/lib/ai/types";
import {
  formatSupportedChainsList,
  isSupportedChain,
} from "@/lib/chains";
import { isPipelineError } from "@/lib/pipeline/errors";
import { runCompilePipeline } from "@/lib/pipeline/run-compile-pipeline";
import {
  stripMarkdownFences,
  validateSource,
} from "@/lib/pipeline/validate-source";

export class ChatOrchestratorError extends Error {
  readonly httpStatus: number;

  constructor(message: string, httpStatus: number, cause?: unknown) {
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = "ChatOrchestratorError";
    this.httpStatus = httpStatus;
  }
}

function truncateDetails(details: string[] | undefined, max = 8): string[] {
  if (!details || details.length === 0) {
    return [];
  }
  return details.slice(0, max).map((d) => d.slice(0, 400));
}

function formatCompileErrorNote(error: ChatCompileError): string {
  const details = truncateDetails(error.details, 12);
  const detailBlock =
    details.length > 0 ? `\nDetails:\n- ${details.join("\n- ")}` : "";
  const name = error.contractName?.trim() || "(unknown)";
  const chain =
    typeof error.chainId === "number" ? String(error.chainId) : "(unknown)";
  const sourceBlock = error.contractSource?.trim()
    ? `\nFull contract the user pasted or was deploying (contractName=${name}, chainId=${chain}):\n\`\`\`solidity\n${error.contractSource.trim()}\n\`\`\``
    : "";
  return `Compile/validation failed (${error.code}): ${error.message}${detailBlock}${sourceBlock}\nRewrite this contract so it compiles and deploys. Keep the user's behavior (names, prices, quantities, functions). Return updated JSON with readyToCompile=true.`;
}

/** Dashboard → external LLM → Chat handoff (and similar pastes). */
function looksLikeStructuredRequirements(message: string): boolean {
  const text = message.trim();
  if (!text) {
    return false;
  }
  if (/finalized contract requirements from an external LLM/i.test(text)) {
    return true;
  }
  if (/##\s*ChainPilot contract requirements/i.test(text)) {
    return true;
  }
  const hasPurpose = /\*\*Purpose:\*\*/i.test(text);
  const hasChain = /\*\*Target chain:\*\*/i.test(text);
  const hasRoles = /\*\*Roles:\*\*/i.test(text);
  return hasPurpose && hasChain && hasRoles;
}

function formatRequirementsNote(): string {
  return [
    "Structured requirements handoff:",
    "Treat the checklist in the user message as completed interview answers.",
    "Do not re-ask fields that are already filled (not TBD).",
    "Ask only about remaining TBD/blank critical fields.",
    "When purpose, roles, pause behavior, and a supported chain are known (plus quantities/price when relevant), confirm in 1–2 sentences and return readyToCompile=true with full contractSource, contractName, chainId, summary, and simulation.",
    "Ignore any Solidity the external LLM included; regenerate under ChainPilot hard rules.",
  ].join("\n");
}

function buildUserContent(
  message: string,
  compileError?: ChatCompileError,
  lastContract?: SessionContractSnapshot,
): string {
  const parts: string[] = [message.trim()];

  if (compileError) {
    parts.push(formatCompileErrorNote(compileError));
  }

  if (!compileError && looksLikeStructuredRequirements(message)) {
    parts.push(formatRequirementsNote());
  }

  if (
    lastContract &&
    !compileError?.contractSource &&
    !looksLikeStructuredRequirements(message) &&
    /update|change|modify|add |fix|revise|paste|error/i.test(message)
  ) {
    parts.push(
      [
        "Prior contract to revise:",
        `contractName=${lastContract.contractName}`,
        `chainId=${lastContract.chainId}`,
        "```solidity",
        lastContract.contractSource,
        "```",
      ].join("\n"),
    );
  }

  return parts.join("\n\n");
}

function toProviderMessages(
  systemPrompt: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
): ProviderMessage[] {
  return [
    { role: "system", content: systemPrompt },
    ...history.map((m) => ({
      role: m.role,
      content: m.content,
    })),
  ];
}

async function callModel(
  messages: ProviderMessage[],
): Promise<ModelChatJson> {
  try {
    const completion = await chatCompletion({
      messages,
      temperature: 0.2,
      responseFormatJson: true,
    });
    return parseModelChatJson(completion.content);
  } catch (error) {
    if (error instanceof AiClientError) {
      const status =
        error.code === "MISCONFIGURED"
          ? 500
          : error.code === "TIMEOUT" || error.code === "NETWORK"
            ? 502
            : 502;
      throw new ChatOrchestratorError(
        error.message,
        status,
        error,
      );
    }
    throw new ChatOrchestratorError(
      error instanceof Error
        ? error.message
        : "Failed to parse or reach the AI model.",
      502,
      error,
    );
  }
}

function publicResponse(
  sessionId: string,
  model: ModelChatJson,
  overrides?: Partial<ChatResponse>,
): ChatResponse {
  const response: ChatResponse = {
    message: overrides?.message ?? model.message,
    readyToCompile: overrides?.readyToCompile ?? model.readyToCompile,
    sessionId,
  };

  const contractSource =
    overrides?.contractSource ?? model.contractSource;
  const contractName = overrides?.contractName ?? model.contractName;
  const chainId = overrides?.chainId ?? model.chainId;
  const summary = overrides?.summary ?? model.summary;
  const simulation = overrides?.simulation ?? model.simulation;

  if (response.readyToCompile) {
    if (contractSource) response.contractSource = contractSource;
    if (contractName) response.contractName = contractName;
    if (chainId !== undefined) response.chainId = chainId;
    if (summary) response.summary = summary;
    if (simulation) response.simulation = simulation;
  }

  return response;
}

type GateOk = {
  ok: true;
  contractSource: string;
  contractName: string;
  chainId: number;
  summary?: string;
};

type GateFail = {
  ok: false;
  reason: string;
  details: string[];
};

function gateReadyContract(model: ModelChatJson): GateOk | GateFail {
  if (!model.readyToCompile) {
    return { ok: false, reason: "not_ready", details: [] };
  }

  if (model.chainId === undefined || !isSupportedChain(model.chainId)) {
    return {
      ok: false,
      reason: "unsupported_chain",
      details: [
        `Unsupported or missing chainId. Supported: ${formatSupportedChainsList()}.`,
      ],
    };
  }

  if (!model.contractSource?.trim()) {
    return {
      ok: false,
      reason: "missing_source",
      details: ["readyToCompile was true but contractSource was empty."],
    };
  }

  const { source: normalized } = stripMarkdownFences(model.contractSource);
  const contractName = model.contractName?.trim();
  if (!contractName) {
    return {
      ok: false,
      reason: "missing_name",
      details: ["readyToCompile was true but contractName was empty."],
    };
  }

  const validation = validateSource(normalized, contractName);
  if (!validation.valid) {
    return {
      ok: false,
      reason: "validation",
      details: validation.errors,
    };
  }

  try {
    runCompilePipeline({
      source: validation.normalizedSource,
      contractName,
      chainId: model.chainId,
    });
  } catch (error) {
    if (isPipelineError(error)) {
      return {
        ok: false,
        reason: "compile",
        details: [
          `${error.code}: ${error.message}`,
          ...truncateDetails(error.details),
        ],
      };
    }
    return {
      ok: false,
      reason: "compile",
      details: [
        error instanceof Error
          ? error.message
          : "Unknown compile pipeline failure.",
      ],
    };
  }

  return {
    ok: true,
    contractSource: validation.normalizedSource,
    contractName,
    chainId: model.chainId,
    summary: model.summary,
  };
}

function correctionUserMessage(
  failure: GateFail,
  previous: ModelChatJson,
): string {
  const priorName = previous.contractName ?? "(unknown)";
  const priorChain = previous.chainId ?? "(unknown)";
  return [
    "Your previous JSON failed ChainPilot gates. Return corrected JSON only.",
    `Failure: ${failure.reason}`,
    ...failure.details.map((d) => `- ${d}`),
    `Prior contractName=${priorName}, chainId=${priorChain}.`,
    "If the chain is unsupported, set readyToCompile=false and explain. Otherwise fix the Solidity, set readyToCompile=true, and include a valid simulation object that matches the contract.",
  ].join("\n");
}

/**
 * Run one chat turn end-to-end.
 */
export async function runChat(input: ChatRequest): Promise<ChatResponse> {
  if (typeof input.sessionId !== "string" || !input.sessionId.trim()) {
    throw new ChatOrchestratorError(
      "sessionId must be a non-empty string (client-generated UUID).",
      400,
    );
  }
  if (typeof input.message !== "string" || !input.message.trim()) {
    throw new ChatOrchestratorError("message must be a non-empty string.", 400);
  }

  const sessionId = input.sessionId.trim();
  const store = getChatSessionStore();
  const session = store.getOrCreate(sessionId);

  // Edit / retry: replace rolling history with the kept turns before this message.
  if (input.priorMessages !== undefined) {
    store.replaceMessages(
      sessionId,
      input.priorMessages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    );
  }
  if (input.dropLastContract) {
    store.clearLastContract(sessionId);
  } else if (input.restoredLastContract) {
    store.setLastContract(sessionId, input.restoredLastContract);
  }

  const userContent = buildUserContent(
    input.message,
    input.compileError,
    session.lastContract,
  );
  store.appendMessage(sessionId, "user", userContent);

  const systemPrompt = buildSystemPrompt({
    lastContract: session.lastContract,
  });

  const history = store.getTrimmedHistory(sessionId).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  let model = await callModel(toProviderMessages(systemPrompt, history));

  // Clarifying / non-ready path
  if (!model.readyToCompile) {
    // Still refuse if model hallucinated an unsupported chain in fields.
    if (
      model.chainId !== undefined &&
      !isSupportedChain(model.chainId) &&
      model.contractSource
    ) {
      model = {
        ...model,
        readyToCompile: false,
        message: `${model.message}\n\nThat chain is not supported. Supported: ${formatSupportedChainsList()}.`,
        contractSource: undefined,
        contractName: undefined,
      };
    }

    store.appendMessage(sessionId, "assistant", JSON.stringify(model));
    return publicResponse(sessionId, model, { readyToCompile: false });
  }

  let gate = gateReadyContract(model);

  if (!gate.ok) {
    // Unsupported chain: never ready; no LLM retry needed beyond clear message.
    if (gate.reason === "unsupported_chain") {
      const refused: ModelChatJson = {
        message: `I can't target that network. ChainPilot only supports: ${formatSupportedChainsList()}.`,
        readyToCompile: false,
      };
      store.appendMessage(sessionId, "assistant", JSON.stringify(refused));
      return publicResponse(sessionId, refused);
    }

    // One correction attempt for validation/compile/malformed ready payloads.
    const correctionMessages: ProviderMessage[] = [
      ...toProviderMessages(systemPrompt, history),
      { role: "assistant", content: JSON.stringify(model) },
      { role: "user", content: correctionUserMessage(gate, model) },
    ];

    try {
      model = await callModel(correctionMessages);
    } catch (error) {
      const fallback: ModelChatJson = {
        message:
          "I generated a draft but couldn't complete a correction pass. Please share the compile error or clarify requirements.",
        readyToCompile: false,
      };
      store.appendMessage(sessionId, "assistant", JSON.stringify(fallback));
      if (error instanceof ChatOrchestratorError) {
        throw error;
      }
      return publicResponse(sessionId, fallback);
    }

    if (!model.readyToCompile) {
      store.appendMessage(sessionId, "assistant", JSON.stringify(model));
      return publicResponse(sessionId, model, { readyToCompile: false });
    }

    gate = gateReadyContract(model);
    if (!gate.ok) {
      const failed: ModelChatJson = {
        message: [
          "I couldn't produce a pipeline-ready contract yet.",
          gate.details[0] ?? "Validation or compilation still failed.",
          "Tell me what to change, or paste the compile error.",
        ].join(" "),
        readyToCompile: false,
      };
      store.appendMessage(sessionId, "assistant", JSON.stringify(failed));
      return publicResponse(sessionId, failed);
    }
  }

  // Gate passed — align simulation identity with gated contract when present.
  const summary = gate.summary ?? model.summary;
  const simulation = model.simulation
    ? {
        ...model.simulation,
        contractName: gate.contractName,
        ...(summary ? { summary } : {}),
      }
    : undefined;

  store.setLastContract(sessionId, {
    contractSource: gate.contractSource,
    contractName: gate.contractName,
    chainId: gate.chainId,
    ...(summary ? { summary } : {}),
    ...(simulation ? { simulation } : {}),
  });

  const ready: ModelChatJson = {
    message: model.message,
    readyToCompile: true,
    contractSource: gate.contractSource,
    contractName: gate.contractName,
    chainId: gate.chainId,
    ...(summary ? { summary } : {}),
    ...(simulation ? { simulation } : {}),
  };

  store.appendMessage(sessionId, "assistant", JSON.stringify(ready));
  return publicResponse(sessionId, ready);
}
