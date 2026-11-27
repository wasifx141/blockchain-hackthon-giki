/**
 * Structured pipeline errors — safe to serialize to API clients.
 * Never attach raw Error.stack to the public response.
 */

import type {
  CompileErrorResponse,
  PipelineErrorCode,
  SupportedChainSummary,
} from "@/lib/pipeline/types";

const HTTP_STATUS_BY_CODE: Record<PipelineErrorCode, number> = {
  INVALID_BODY: 400,
  UNSUPPORTED_CHAIN: 400,
  VALIDATION_FAILED: 400,
  COMPILATION_FAILED: 422,
  CONTRACT_NOT_FOUND: 422,
  POST_CHECK_FAILED: 422,
  INTERNAL_ERROR: 500,
};

export class PipelineError extends Error {
  readonly code: PipelineErrorCode;
  readonly details?: string[];
  readonly supportedChains?: SupportedChainSummary[];
  readonly httpStatus: number;

  constructor(
    code: PipelineErrorCode,
    message: string,
    options?: {
      details?: string[];
      supportedChains?: SupportedChainSummary[];
      cause?: unknown;
    },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "PipelineError";
    this.code = code;
    this.details = options?.details;
    this.supportedChains = options?.supportedChains;
    this.httpStatus = HTTP_STATUS_BY_CODE[code];
  }

  toJSON(): CompileErrorResponse {
    const body: CompileErrorResponse = {
      success: false,
      code: this.code,
      message: this.message,
    };
    if (this.details && this.details.length > 0) {
      body.details = this.details;
    }
    if (this.supportedChains) {
      body.supportedChains = this.supportedChains;
    }
    return body;
  }
}

export function isPipelineError(value: unknown): value is PipelineError {
  return value instanceof PipelineError;
}

/**
 * Convert any thrown value into a client-safe CompileErrorResponse.
 * Unexpected errors become INTERNAL_ERROR without leaking stacks.
 */
export function toCompileErrorResponse(error: unknown): {
  body: CompileErrorResponse;
  httpStatus: number;
} {
  if (isPipelineError(error)) {
    return { body: error.toJSON(), httpStatus: error.httpStatus };
  }

  const message =
    error instanceof Error && error.message
      ? "An unexpected server error occurred during compilation."
      : "An unexpected server error occurred during compilation.";

  return {
    body: {
      success: false,
      code: "INTERNAL_ERROR",
      message,
    },
    httpStatus: 500,
  };
}
