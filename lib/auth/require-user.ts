/**
 * Auth guards for API routes and server components.
 */

import type { NextRequest } from "next/server";
import { AuthError } from "@/lib/auth/errors";
import {
  getSession,
  getSessionFromRequest,
  type AuthUser,
  type SessionPayload,
} from "@/lib/auth/session";

export type AuthenticatedUser = AuthUser & { sessionId: string };

function toAuthenticated(session: SessionPayload): AuthenticatedUser {
  return {
    id: session.user.id,
    email: session.user.email,
    linkedWalletAddress: session.user.linkedWalletAddress,
    sessionId: session.sessionId,
  };
}

/** Require a valid session from cookies() (RSC / route handlers without Request). */
export async function requireUser(): Promise<AuthenticatedUser> {
  const session = await getSession();
  if (!session) {
    throw new AuthError("UNAUTHORIZED", "Sign in to continue.", 401);
  }
  return toAuthenticated(session);
}

/** Require a valid session from an incoming Request. */
export async function requireUserFromRequest(
  request: NextRequest | Request,
): Promise<AuthenticatedUser> {
  const session = await getSessionFromRequest(request);
  if (!session) {
    throw new AuthError("UNAUTHORIZED", "Sign in to continue.", 401);
  }
  return toAuthenticated(session);
}
