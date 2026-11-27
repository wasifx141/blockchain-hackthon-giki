/**
 * Shared DB / deployments API error helpers.
 */

import { NextResponse } from "next/server";
import { Prisma } from "@/lib/generated/prisma";
import { DatabaseConfigError } from "@/lib/db";

export type DeploymentsApiErrorCode =
  | "INVALID_BODY"
  | "INVALID_ADDRESS"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "CONFLICT"
  | "DATABASE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export class DeploymentsApiError extends Error {
  readonly code: DeploymentsApiErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: DeploymentsApiErrorCode,
    message: string,
    status: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DeploymentsApiError";
    this.code = code;
    this.status = status;
    if (details) {
      this.details = details;
    }
  }

  toJSON() {
    return {
      success: false as const,
      code: this.code,
      message: this.message,
      ...(this.details ? { details: this.details } : {}),
    };
  }
}

export function jsonError(error: DeploymentsApiError) {
  return NextResponse.json(error.toJSON(), { status: error.status });
}

/**
 * Map Prisma / config failures to API responses (no stack traces).
 */
export function toDeploymentsErrorResponse(error: unknown): NextResponse {
  if (error instanceof DeploymentsApiError) {
    return jsonError(error);
  }

  if (error instanceof DatabaseConfigError) {
    return jsonError(
      new DeploymentsApiError(
        "DATABASE_UNAVAILABLE",
        error.message,
        503,
      ),
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002" || error.code === "23505") {
      return jsonError(
        new DeploymentsApiError(
          "CONFLICT",
          "A deployment with this chainId and contractAddress already exists.",
          409,
          { prismaCode: error.code },
        ),
      );
    }
    if (error.code === "P2025") {
      return jsonError(
        new DeploymentsApiError(
          "NOT_FOUND",
          "Deployment not found.",
          404,
          { prismaCode: error.code },
        ),
      );
    }
  }

  // Neon HTTP adapter sometimes exposes raw Postgres codes.
  const pgCode =
    typeof error === "object" &&
    error &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string"
      ? (error as { code: string }).code
      : undefined;
  if (pgCode === "23505") {
    return jsonError(
      new DeploymentsApiError(
        "CONFLICT",
        "A deployment with this chainId and contractAddress already exists.",
        409,
        { prismaCode: pgCode },
      ),
    );
  }

  console.error("[deployments-api]", error);
  return jsonError(
    new DeploymentsApiError(
      "INTERNAL_ERROR",
      "Unexpected database error.",
      500,
    ),
  );
}
