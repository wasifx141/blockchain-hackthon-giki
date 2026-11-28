/**
 * Shared HTTP wrapper for /api/mcp routes.
 * Logs a short code only — never the API key, approval token, or source.
 */

import { NextResponse } from "next/server";
import { Prisma } from "@/lib/generated/prisma";

import { DatabaseConfigError } from "@/lib/db";
import { databaseUnavailable, invalidBody, unexpected } from "@/lib/mcp/messages";
import type { McpEnvelope, McpRouteResult } from "@/lib/mcp/types";

export function logMcp(route: string, httpStatus: number, code: string): void {
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      scope: "mcp",
      route,
      httpStatus,
      code,
    }),
  );
}

export function mcpJson(result: McpRouteResult): NextResponse {
  return NextResponse.json(result.body, { status: result.httpStatus });
}

export async function readJsonObject(
  request: Request,
): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; detail: string }> {
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, detail: "The body could not be read." };
  }
  if (!text.trim()) {
    return { ok: true, value: {} };
  }
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, detail: "The body must be a JSON object." };
    }
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, detail: "The body is not valid JSON." };
  }
}

export function invalidBodyResult(detail: string): McpRouteResult {
  return { httpStatus: 400, body: invalidBody(detail) };
}

export async function runMcpRoute(
  route: string,
  fn: () => Promise<McpRouteResult>,
): Promise<NextResponse> {
  try {
    const result = await fn();
    logMcp(route, result.httpStatus, result.body.status);
    return mcpJson(result);
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      logMcp(route, 503, "DATABASE_UNAVAILABLE");
      return NextResponse.json(databaseUnavailable(), { status: 503 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      logMcp(route, 500, error.code);
      return NextResponse.json(unexpected(), { status: 500 });
    }
    const name = error instanceof Error ? error.name : "Error";
    logMcp(route, 500, name);
    return NextResponse.json(unexpected(), { status: 500 });
  }
}

export function result(
  httpStatus: number,
  body: McpEnvelope,
): McpRouteResult {
  return { httpStatus, body };
}
