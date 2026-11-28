/**
 * High-level auth flows: request code, verify + create session, logout.
 */

import { getDb } from "@/lib/db";
import {
  consumeVerificationCode,
  normalizeEmail,
  requestVerificationCode,
} from "@/lib/auth/codes";
import type { AuthPurpose } from "@/lib/auth/constants";
import { isAuthPurpose } from "@/lib/auth/constants";
import { AuthError } from "@/lib/auth/errors";
import {
  attachSessionCookie,
  clearSessionCookie,
  createSession,
  destroySessionByToken,
  getSessionFromRequest,
  readSessionTokenFromRequest,
  type AuthUser,
} from "@/lib/auth/session";
import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";

const USER_SELECT = {
  id: true,
  email: true,
  linkedWalletAddress: true,
} as const;

function toAuthUser(row: {
  id: string;
  email: string;
  linkedWalletAddress: string | null;
}): AuthUser {
  return {
    id: row.id,
    email: row.email,
    linkedWalletAddress: row.linkedWalletAddress,
  };
}

export function parsePurpose(value: unknown): AuthPurpose {
  if (!isAuthPurpose(value)) {
    throw new AuthError(
      "INVALID_BODY",
      'purpose must be "signup", "signin", or "recovery".',
      400,
    );
  }
  return value;
}

export async function handleRequestCode(body: {
  email?: unknown;
  purpose?: unknown;
}) {
  const purpose = parsePurpose(body.purpose);
  return requestVerificationCode({
    email: normalizeEmail(body.email),
    purpose,
  });
}

export async function handleVerifyCode(
  request: Request,
  body: {
    email?: unknown;
    code?: unknown;
    purpose?: unknown;
  },
): Promise<{ response: NextResponse; user: AuthUser }> {
  const purpose = parsePurpose(body.purpose);
  const { email } = await consumeVerificationCode({
    email: normalizeEmail(body.email),
    code: typeof body.code === "string" ? body.code : "",
    purpose,
  });

  const db = getDb();
  let user = await db.user.findUnique({
    where: { email },
    select: USER_SELECT,
  });

  if (purpose === "signup") {
    if (user) {
      throw new AuthError(
        "USER_EXISTS",
        "An account with this email already exists. Sign in instead.",
        409,
      );
    }
    user = await db.user.create({
      data: {
        email,
        emailVerifiedAt: new Date(),
      },
      select: USER_SELECT,
    });
  } else {
    if (!user) {
      throw new AuthError(
        "USER_NOT_FOUND",
        "No account found for this email. Create an account first.",
        404,
      );
    }
    if (purpose === "recovery" || purpose === "signin") {
      await db.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      });
    }
  }

  const authUser = toAuthUser(user);
  const { token, expiresAt } = await createSession({
    userId: user.id,
    userAgent: request.headers.get("user-agent"),
  });

  const response = NextResponse.json({
    success: true,
    user: authUser,
  });
  attachSessionCookie(response, token, expiresAt);
  return { response, user: authUser };
}

export async function handleLogout(request: Request): Promise<NextResponse> {
  const token = readSessionTokenFromRequest(request);
  await destroySessionByToken(token);
  const response = NextResponse.json({ success: true });
  clearSessionCookie(response);
  return response;
}

export async function handleMe(request: Request): Promise<NextResponse> {
  const session = await getSessionFromRequest(request);
  if (!session) {
    throw new AuthError("UNAUTHORIZED", "Sign in to continue.", 401);
  }
  return NextResponse.json({
    success: true,
    user: session.user,
  });
}

function parseWalletAddress(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new AuthError(
      "INVALID_BODY",
      'Field "address" must be a wallet address string.',
      400,
    );
  }
  const raw = value.trim();
  if (!isAddress(raw)) {
    throw new AuthError(
      "INVALID_BODY",
      "That does not look like a valid Ethereum address.",
      400,
    );
  }
  return getAddress(raw);
}

/** Link (or replace) the customer's deploy wallet. Address only — never a key. */
export async function handleLinkWallet(
  request: Request,
  body: { address?: unknown },
): Promise<NextResponse> {
  const session = await getSessionFromRequest(request);
  if (!session) {
    throw new AuthError("UNAUTHORIZED", "Sign in to continue.", 401);
  }
  const address = parseWalletAddress(body.address);
  const user = await getDb().user.update({
    where: { id: session.user.id },
    data: { linkedWalletAddress: address },
    select: USER_SELECT,
  });
  return NextResponse.json({
    success: true,
    user: toAuthUser(user),
  });
}

/** Clear the linked deploy wallet (browser disconnect does not do this alone). */
export async function handleUnlinkWallet(
  request: Request,
): Promise<NextResponse> {
  const session = await getSessionFromRequest(request);
  if (!session) {
    throw new AuthError("UNAUTHORIZED", "Sign in to continue.", 401);
  }
  const user = await getDb().user.update({
    where: { id: session.user.id },
    data: { linkedWalletAddress: null },
    select: USER_SELECT,
  });
  return NextResponse.json({
    success: true,
    user: toAuthUser(user),
  });
}
