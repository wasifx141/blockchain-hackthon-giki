/**
 * OpenAI-compatible Chat Completions client.
 * Works with OpenAI, Groq, Together, Ollama (`/v1`), Gemini OpenAI compat, etc.
 *
 * Env:
 *   AI_BASE_URL          OpenAI-compatible base URL
 *   AI_API_KEY           Bearer token (or use OPENAI_API_KEY / GEMINI_API_KEY)
 *   AI_MODEL             model id
 *   OPENAI_API_KEY       when set without AI_BASE_URL, prefers OpenAI; also auto-fallback
 *   GEMINI_API_KEY       when set (and no OpenAI-forced primary), uses Gemini OpenAI-compat
 *   AI_FALLBACK_BASE_URL optional second provider base (same OpenAI-compat shape)
 *   AI_FALLBACK_API_KEY  optional second provider key
 *   AI_FALLBACK_MODEL    optional second model (reuses primary base/key if URL unset)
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
  /** Stable model used when the primary Gemini model is overloaded. */
  fallbackModel: "gemini-2.5-flash",
} as const;

export type AiClientConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
};

export type AiProviderSlot = {
  /** Short label for logs (e.g. "primary", "openai-fallback"). */
  name: string;
  config: AiClientConfig;
};

export type ChatCompletionOptions = {
  messages: ProviderMessage[];
  temperature?: number;
  /** Prefer JSON object mode; retry without it if the provider rejects the format. */
  responseFormatJson?: boolean;
  /** Override model for a single call. */
  model?: string;
  timeoutMs?: number;
  /** Skip multi-provider fallback (default: false — try fallbacks on transient errors). */
  disableFallback?: boolean;
};

export type ChatCompletionResult = {
  content: string;
  model: string;
  usedJsonResponseFormat: boolean;
  finishReason?: string;
  /** Which provider slot produced the result. */
  provider?: string;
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

function sameEndpoint(a: AiClientConfig, b: AiClientConfig): boolean {
  return (
    trimTrailingSlash(a.baseUrl) === trimTrailingSlash(b.baseUrl) &&
    a.model === b.model &&
    a.apiKey === b.apiKey
  );
}

function isGeminiBase(baseUrl: string): boolean {
  return baseUrl.includes("generativelanguage.googleapis.com");
}

function isOpenAiBase(baseUrl: string): boolean {
  return baseUrl.includes("api.openai.com");
}

/**
 * Resolve primary client config from environment (with Phase 4 defaults).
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

  // Explicit AI_BASE_URL wins. Otherwise OPENAI_API_KEY → OpenAI, else Gemini.
  const useOpenAI = !envBaseUrl && Boolean(openaiKey);
  const useGemini = !envBaseUrl && !useOpenAI && Boolean(geminiKey);

  const baseUrl =
    overrides.baseUrl ??
    envBaseUrl ??
    (useOpenAI ? OPENAI_COMPAT.baseUrl : undefined) ??
    (useGemini ? GEMINI_OPENAI_COMPAT.baseUrl : undefined) ??
    AI_CLIENT_DEFAULTS.baseUrl;
  const apiKey =
    overrides.apiKey ??
    envApiKey ??
    (useOpenAI || isOpenAiBase(baseUrl) ? openaiKey : undefined) ??
    (useGemini || isGeminiBase(baseUrl) ? geminiKey : undefined) ??
    openaiKey ??
    geminiKey ??
    AI_CLIENT_DEFAULTS.apiKey;
  const model =
    overrides.model ??
    envModel ??
    (useOpenAI ? OPENAI_COMPAT.model : undefined) ??
    (useGemini ? GEMINI_OPENAI_COMPAT.model : undefined) ??
    (isGeminiBase(baseUrl) ? GEMINI_OPENAI_COMPAT.model : undefined) ??
    (isOpenAiBase(baseUrl) ? OPENAI_COMPAT.model : undefined) ??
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

/**
 * Ordered provider list: primary, then configured / auto fallbacks.
 * Dedupes identical endpoint+model+key slots.
 */
export function resolveAiProviders(
  overrides: Partial<AiClientConfig> = {},
): AiProviderSlot[] {
  const primary = getAiClientConfig(overrides);
  const slots: AiProviderSlot[] = [{ name: "primary", config: primary }];

  const pushUnique = (name: string, config: AiClientConfig) => {
    if (slots.some((s) => sameEndpoint(s.config, config))) return;
    slots.push({ name, config });
  };

  const timeoutMs = primary.timeoutMs;
  const fallbackBase = envOrUndefined(process.env.AI_FALLBACK_BASE_URL);
  const fallbackKey = envOrUndefined(process.env.AI_FALLBACK_API_KEY);
  const fallbackModel = envOrUndefined(process.env.AI_FALLBACK_MODEL);

  if (fallbackBase || fallbackModel || fallbackKey) {
    pushUnique("env-fallback", {
      baseUrl: trimTrailingSlash(fallbackBase ?? primary.baseUrl),
      apiKey: fallbackKey ?? primary.apiKey,
      model: fallbackModel ?? primary.model,
      timeoutMs,
    });
  }

  const openaiKey = envOrUndefined(process.env.OPENAI_API_KEY);
  const geminiKey = envOrUndefined(process.env.GEMINI_API_KEY);

  // Cross-provider auto-fallback when the other key is available.
  if (openaiKey && !isOpenAiBase(primary.baseUrl)) {
    pushUnique("openai-fallback", {
      baseUrl: OPENAI_COMPAT.baseUrl,
      apiKey: openaiKey,
      model: OPENAI_COMPAT.model,
      timeoutMs,
    });
  }

  if (geminiKey && !isGeminiBase(primary.baseUrl)) {
    pushUnique("gemini-fallback", {
      baseUrl: GEMINI_OPENAI_COMPAT.baseUrl,
      apiKey: geminiKey,
      model: GEMINI_OPENAI_COMPAT.model,
      timeoutMs,
    });
  }

  // Same Gemini endpoint, stable model — helps when preview models are overloaded.
  if (isGeminiBase(primary.baseUrl)) {
    const altModel =
      envOrUndefined(process.env.AI_GEMINI_FALLBACK_MODEL) ??
      GEMINI_OPENAI_COMPAT.fallbackModel;
    if (altModel !== primary.model) {
      pushUnique("gemini-model-fallback", {
        baseUrl: primary.baseUrl,
        apiKey: geminiKey ?? primary.apiKey,
        model: altModel,
        timeoutMs,
      });
    }
  }

  return slots;
}

/**
 * True when the failure is worth trying another provider / model.
 */
export function isTransientProviderFailure(error: AiClientError): boolean {
  if (error.code === "TIMEOUT" || error.code === "NETWORK") return true;
  if (error.code === "EMPTY_RESPONSE") return true;
  if (error.code !== "HTTP_ERROR") return false;

  if (
    error.status === 429 ||
    error.status === 500 ||
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504
  ) {
    return true;
  }

  const haystack = `${error.message}\n${error.providerBody ?? ""}`.toLowerCase();
  return (
    haystack.includes("high demand") ||
    haystack.includes("overloaded") ||
    haystack.includes("unavailable") ||
    haystack.includes("capacity") ||
    haystack.includes("rate limit") ||
    haystack.includes("resource_exhausted") ||
    haystack.includes("temporarily") ||
    haystack.includes("try again") ||
    haystack.includes("quota")
  );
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

async function chatCompletionOnProvider(
  options: ChatCompletionOptions,
  config: AiClientConfig,
  providerName: string,
): Promise<ChatCompletionResult> {
  assertConfigured(config);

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
      provider: providerName,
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
        `[ChainPilot AI] ${providerName}: response_format=json_object rejected; retrying without it.`,
      );
      return attempt(false);
    }
    throw error;
  }
}

export type ChatCompletionFn = (
  options: ChatCompletionOptions,
  configOverrides?: Partial<AiClientConfig>,
) => Promise<ChatCompletionResult>;

let chatCompletionOverride: ChatCompletionFn | null = null;

/**
 * Test-only hook. Pass null to restore the real provider client.
 * Production routes never call this.
 */
export function setChatCompletionForTests(fn: ChatCompletionFn | null): void {
  chatCompletionOverride = fn;
}

/**
 * Call an OpenAI-compatible /chat/completions endpoint.
 * When responseFormatJson is true, retries once without response_format if rejected.
 * On transient failures (high demand, 429, 503, timeout, …), tries configured fallbacks.
 */
export async function chatCompletion(
  options: ChatCompletionOptions,
  configOverrides: Partial<AiClientConfig> = {},
): Promise<ChatCompletionResult> {
  if (chatCompletionOverride) {
    return chatCompletionOverride(options, configOverrides);
  }

  if (!options.messages?.length) {
    throw new AiClientError(
      "MISCONFIGURED",
      "chatCompletion requires a non-empty messages array.",
    );
  }

  const providers = options.disableFallback
    ? [{ name: "primary", config: getAiClientConfig(configOverrides) }]
    : resolveAiProviders(configOverrides);

  if (providers.length === 0) {
    throw new AiClientError(
      "MISCONFIGURED",
      "No AI providers configured. Set AI_* / GEMINI_API_KEY / OPENAI_API_KEY.",
    );
  }

  let lastError: AiClientError | undefined;

  for (let i = 0; i < providers.length; i++) {
    const slot = providers[i]!;
    try {
      const result = await chatCompletionOnProvider(
        options,
        slot.config,
        slot.name,
      );
      if (i > 0) {
        console.warn(
          `[ChainPilot AI] succeeded via fallback "${slot.name}" (${slot.config.model}).`,
        );
      }
      return result;
    } catch (error) {
      if (!(error instanceof AiClientError)) throw error;
      lastError = error;

      const hasNext = i < providers.length - 1;
      if (!hasNext || !isTransientProviderFailure(error)) {
        throw error;
      }

      console.warn(
        `[ChainPilot AI] "${slot.name}" failed (${error.code}${error.status ? ` ${error.status}` : ""}): ${error.message.slice(0, 180)}. Trying fallback…`,
      );
    }
  }

  throw (
    lastError ??
    new AiClientError("NETWORK", "All AI providers failed.")
  );
}
