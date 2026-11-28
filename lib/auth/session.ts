/**
 * Server sessions stored in Postgres; raw token lives in an httpOnly cookie.
 */

import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  AUTH_SESSION_TTL_MS,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/constants";
import { generateSessionToken, hashSecret } from "@/lib/auth/crypto";

export type AuthUser = {
  id: string;
  email: string;
  /** Checksummed address the user linked for MCP deploys; null until connected. */
  linkedWalletAddress: string | null;
};

export type SessionPayload = {
  sessionId: string;
  user: AuthUser;
};

function cookieSecure(): boolean {
  return process.env.NODE_ENV === "production";
}

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function readSessionTokenFromRequest(
  request: NextRequest | Request,
): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  const parts = header.split(";");
  for (const part of parts) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === SESSION_COOKIE_NAME) {
      const value = rest.join("=").trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

export async function createSession(input: {
  userId: string;
  userAgent?: string | null;
}): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + AUTH_SESSION_TTL_MS);

  await db.session.create({
    data: {
      userId: input.userId,
      tokenHash: hashSecret(token),
      expiresAt,
      userAgent: input.userAgent?.slice(0, 512) || null,
    },
  });

  return { token, expiresAt };
}

export function attachSessionCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date,
): void {
  const maxAge = Math.max(
    1,
    Math.floor((expiresAt.getTime() - Date.now()) / 1000),
  );
  response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions(maxAge));
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    ...sessionCookieOptions(0),
    maxAge: 0,
  });
}

async function lookupSessionByToken(
  token: string | null | undefined,
): Promise<SessionPayload | null> {
  if (!token) return null;
  const db = getDb();
  const tokenHash = hashSecret(token);
  const row = await db.session.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      user: {
        select: { id: true, email: true, linkedWalletAddress: true },
      },
    },
  });

  if (!row) return null;
  if (row.expiresAt.getTime() <= Date.now()) {
    await db.session.delete({ where: { id: row.id } }).catch(() => undefined);
    return null;
  }

  return {
    sessionId: row.id,
    user: {
      id: row.user.id,
      email: row.user.email,
      linkedWalletAddress: row.user.linkedWalletAddress,
    },
  };
}

/** Resolve the current session from a Request (API routes / proxy). */
export async function getSessionFromRequest(
  request: NextRequest | Request,
): Promise<SessionPayload | null> {
  return lookupSessionByToken(readSessionTokenFromRequest(request));
}

/** Resolve the current session from Next.js cookies() (Server Components). */
export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  return lookupSessionByToken(jar.get(SESSION_COOKIE_NAME)?.value);
}

export async function destroySessionByToken(
  token: string | null | undefined,
): Promise<void> {
  if (!token) return;
  const db = getDb();
  await db.session
    .deleteMany({ where: { tokenHash: hashSecret(token) } })
    .catch(() => undefined);
}

export async function destroySession(sessionId: string): Promise<void> {
  const db = getDb();
  await db.session.delete({ where: { id: sessionId } }).catch(() => undefined);
}
