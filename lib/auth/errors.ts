/**
 * Auth API errors — map cleanly to JSON responses.
 */

import { NextResponse } from "next/server";

export type AuthErrorCode =
  | "INVALID_BODY"
  | "INVALID_EMAIL"
  | "INVALID_CODE"
  | "EXPIRED_CODE"
  | "CODE_CONSUMED"
  | "TOO_MANY_ATTEMPTS"
  | "RATE_LIMITED"
  | "USER_EXISTS"
  | "USER_NOT_FOUND"
  | "UNAUTHORIZED"
  | "EMAIL_SEND_FAILED"
  | "MISCONFIGURED"
  | "INTERNAL_ERROR";

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  readonly status: number;

  constructor(code: AuthErrorCode, message: string, status: number) {
    super(message);
    this.name = "AuthError";
    this.code = code;
    this.status = status;
  }

  toJSON() {
    return {
      success: false as const,
      code: this.code,
      message: this.message,
    };
  }
}

export function jsonAuthError(error: AuthError) {
  return NextResponse.json(error.toJSON(), { status: error.status });
}

export function toAuthErrorResponse(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return jsonAuthError(error);
  }
  console.error("[auth-api]", error);
  return jsonAuthError(
    new AuthError("INTERNAL_ERROR", "Unexpected authentication error.", 500),
  );
}
