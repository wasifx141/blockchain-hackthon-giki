/**
 * OpenAI-compatible Chat Completions client.
 * Works with OpenAI, Groq, Together, Ollama (`/v1`), Gemini OpenAI compat, etc.
 *
 * Env:
 *   AI_BASE_URL      OpenAI-compatible base URL
 *   AI_API_KEY       Bearer token (or use OPENAI_API_KEY / GEMINI_API_KEY)
 *   AI_MODEL         model id
 *   OPENAI_API_KEY   when set, prefers OpenAI (api.openai.com)
 *   GEMINI_API_KEY   when set (and no OpenAI key), uses Gemini OpenAI-compat
 */

import type { ProviderMessage } from "@/lib/ai/types";

export const AI_CLIENT_DEFAULTS = {
  baseUrl: "http://127.0.0.1:11434/v1",
  apiKey: "ollama",
  model: "llama3.2",
  timeoutMs: 120_000,
  temperature: 0.2,
} as const;

export const OPENAI_COMPAT = {
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
} as const;

/** Gemini OpenAI-compatible Chat Completions endpoint. */
export const GEMINI_OPENAI_COMPAT = {
  baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
  model: "gemini-3-flash-preview",
} as const;

export type AiClientConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
};

export type ChatCompletionOptions = {
  messages: ProviderMessage[];
  temperature?: number;
  /** Prefer JSON object mode; retry without it if the provider rejects the format. */
  responseFormatJson?: boolean;
  /** Override model for a single call. */
  model?: string;
  timeoutMs?: number;
};

export type ChatCompletionResult = {
  content: string;
  model: string;
  usedJsonResponseFormat: boolean;
  finishReason?: string;
};

export class AiClientError extends Error {
  readonly code:
    | "MISCONFIGURED"
    | "TIMEOUT"
    | "HTTP_ERROR"
    | "EMPTY_RESPONSE"
    | "NETWORK";
  readonly status?: number;
  readonly providerBody?: string;

  constructor(
    code: AiClientError["code"],
    message: string,
    options?: { status?: number; providerBody?: string; cause?: unknown },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "AiClientError";
    this.code = code;
    this.status = options?.status;
    this.providerBody = options?.providerBody;
  }
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function envOrUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Resolve client config from environment (with Phase 4 defaults).
 * Priority: explicit AI_* → OPENAI_API_KEY → GEMINI_API_KEY → Ollama defaults.
 */
export function getAiClientConfig(
  overrides: Partial<AiClientConfig> = {},
): AiClientConfig {
  const openaiKey = envOrUndefined(process.env.OPENAI_API_KEY);
  const geminiKey = envOrUndefined(process.env.GEMINI_API_KEY);
  const envBaseUrl = envOrUndefined(process.env.AI_BASE_URL);
  const envApiKey = envOrUndefined(process.env.AI_API_KEY);
  const envModel = envOrUndefined(process.env.AI_MODEL);

  // OPENAI_API_KEY present → force OpenAI. Else GEMINI_API_KEY → Gemini.
  // Explicit AI_* still wins for base/model when not auto-routing.
  const useOpenAI = Boolean(openaiKey);
  const useGemini = !useOpenAI && Boolean(geminiKey);

  const baseUrl =
    overrides.baseUrl ??
    (useOpenAI ? OPENAI_COMPAT.baseUrl : undefined) ??
    (useGemini && !envBaseUrl ? GEMINI_OPENAI_COMPAT.baseUrl : undefined) ??
    envBaseUrl ??
    AI_CLIENT_DEFAULTS.baseUrl;
  const apiKey =
    overrides.apiKey ??
    envApiKey ??
    (useOpenAI ? openaiKey : undefined) ??
    (useGemini ? geminiKey : undefined) ??
    AI_CLIENT_DEFAULTS.apiKey;
  const model =
    overrides.model ??
    (useOpenAI ? OPENAI_COMPAT.model : undefined) ??
    (useGemini && !envModel ? GEMINI_OPENAI_COMPAT.model : undefined) ??
    envModel ??
    AI_CLIENT_DEFAULTS.model;
  const timeoutMs =
    overrides.timeoutMs ??
    (Number.isFinite(Number(process.env.AI_TIMEOUT_MS))
      ? Number(process.env.AI_TIMEOUT_MS)
      : AI_CLIENT_DEFAULTS.timeoutMs);

  return {
    baseUrl: trimTrailingSlash(baseUrl),
    apiKey: apiKey!,
    model,
    timeoutMs,
  };
}

function assertConfigured(config: AiClientConfig): void {
  if (!config.baseUrl) {
    throw new AiClientError(
      "MISCONFIGURED",
      "AI_BASE_URL is empty. Set it to an OpenAI-compatible base (e.g. http://127.0.0.1:11434/v1).",
    );
  }
  if (!config.model) {
    throw new AiClientError(
      "MISCONFIGURED",
      "AI_MODEL is empty. Set it to a model id (e.g. llama3.2 or gpt-4o-mini).",
    );
  }
  // apiKey may be a placeholder for local providers; still require non-empty string.
  if (!config.apiKey) {
    throw new AiClientError(
      "MISCONFIGURED",
      "AI_API_KEY is empty. For Ollama use AI_API_KEY=ollama; for OpenAI set your sk- key.",
    );
  }
}

type ProviderChatResponse = {
  choices?: Array<{
    message?: { content?: string | null; role?: string };
    finish_reason?: string;
  }>;
  error?: { message?: string; type?: string; code?: string };
  model?: string;
};

function looksLikeJsonFormatUnsupported(status: number, body: string): boolean {
  const lower = body.toLowerCase();
  if (status === 400 || status === 422) {
    if (
      lower.includes("response_format") ||
      lower.includes("json_object") ||
      lower.includes("json mode") ||
      lower.includes("unknown field") ||
      lower.includes("not supported")
    ) {
      return true;
    }
  }
  return false;
}

async function postChatCompletions(
  config: AiClientConfig,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<{ status: number; json: ProviderChatResponse; raw: string }> {
  const url = `${config.baseUrl}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const raw = await response.text();
    let json: ProviderChatResponse = {};
    try {
      json = raw ? (JSON.parse(raw) as ProviderChatResponse) : {};
    } catch {
      // Non-JSON error pages still surface as HTTP_ERROR below.
    }

    return { status: response.status, json, raw };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "AbortError" || error.message.includes("aborted"))
    ) {
      throw new AiClientError(
        "TIMEOUT",
        `AI request timed out after ${timeoutMs}ms. Check AI_BASE_URL / model load time.`,
        { cause: error },
      );
    }
    throw new AiClientError(
      "NETWORK",
      `Failed to reach AI provider at ${config.baseUrl}. Is the server running?`,
      { cause: error },
    );
  } finally {
    clearTimeout(timer);
  }
}

function extractContent(json: ProviderChatResponse): {
  content: string;
  finishReason?: string;
  model?: string;
} {
  const choice = json.choices?.[0];
  const content = choice?.message?.content;
  if (typeof content !== "string" || content.trim().length === 0) {
    throw new AiClientError(
      "EMPTY_RESPONSE",
      "AI provider returned an empty message. Try a different AI_MODEL or check provider logs.",
      {
        providerBody: json.error?.message,
      },
    );
  }
  return {
    content,
    finishReason: choice?.finish_reason,
    model: json.model,
  };
}

/**
 * Call an OpenAI-compatible /chat/completions endpoint.
 * When responseFormatJson is true, retries once without response_format if rejected.
 */
export async function chatCompletion(
  options: ChatCompletionOptions,
  configOverrides: Partial<AiClientConfig> = {},
): Promise<ChatCompletionResult> {
  const config = getAiClientConfig(configOverrides);
  assertConfigured(config);

  if (!options.messages?.length) {
    throw new AiClientError(
      "MISCONFIGURED",
      "chatCompletion requires a non-empty messages array.",
    );
  }

  const model = options.model ?? config.model;
  const temperature = options.temperature ?? AI_CLIENT_DEFAULTS.temperature;
  const timeoutMs = options.timeoutMs ?? config.timeoutMs;
  const wantJson = options.responseFormatJson !== false;

  const baseBody: Record<string, unknown> = {
    model,
    messages: options.messages,
    temperature,
    stream: false,
  };

  const attempt = async (
    withJsonFormat: boolean,
  ): Promise<ChatCompletionResult> => {
    const body = { ...baseBody };
    if (withJsonFormat) {
      body.response_format = { type: "json_object" };
    }

    const { status, json, raw } = await postChatCompletions(
      config,
      body,
      timeoutMs,
    );

    if (status < 200 || status >= 300) {
      const providerMessage =
        json.error?.message ||
        raw.slice(0, 400) ||
        `HTTP ${status} from AI provider`;

      if (withJsonFormat && looksLikeJsonFormatUnsupported(status, raw)) {
        throw new AiClientError("HTTP_ERROR", providerMessage, {
          status,
          providerBody: raw.slice(0, 1000),
        });
      }

      throw new AiClientError(
        "HTTP_ERROR",
        `AI provider error (${status}): ${providerMessage}`,
        { status, providerBody: raw.slice(0, 1000) },
      );
    }

    const extracted = extractContent(json);
    return {
      content: extracted.content,
      model: extracted.model ?? model,
      usedJsonResponseFormat: withJsonFormat,
      finishReason: extracted.finishReason,
    };
  };

  if (!wantJson) {
    return attempt(false);
  }

  try {
    return await attempt(true);
  } catch (error) {
    // Ollama / some proxies reject response_format — retry once without it.
    if (
      error instanceof AiClientError &&
      error.code === "HTTP_ERROR" &&
      (error.status === 400 ||
        error.status === 422 ||
        looksLikeJsonFormatUnsupported(
          error.status ?? 400,
          error.providerBody ?? error.message,
        ))
    ) {
      console.warn(
        "[ChainPilot AI] response_format=json_object rejected; retrying without it.",
      );
      return attempt(false);
    }
    throw error;
  }
}
