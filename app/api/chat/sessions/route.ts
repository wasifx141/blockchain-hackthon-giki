/**
 * GET  /api/chat/sessions
 * POST /api/chat/sessions  { title?, walletAddress? }
 *
 * Scoped to the authenticated user.
 */

import { NextResponse } from "next/server";

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import {
  createChatSession,
  listChatSessions,
} from "@/lib/db/chat";
import {
  DeploymentsApiError,
  toDeploymentsErrorResponse,
} from "@/lib/db/errors";

export async function GET(request: Request) {
  try {
    const user = await requireUserFromRequest(request);
    const sessions = await listChatSessions({ userId: user.id });
    return NextResponse.json({ success: true, sessions });
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    return toDeploymentsErrorResponse(error);
  }
}

type PostBody = {
  walletAddress?: unknown;
  title?: unknown;
};

export async function POST(request: Request) {
  try {
    const user = await requireUserFromRequest(request);
    let body: PostBody;
    try {
      body = (await request.json()) as PostBody;
    } catch {
      throw new DeploymentsApiError("INVALID_BODY", "Invalid JSON body.", 400);
    }

    const session = await createChatSession({
      userId: user.id,
      ...(typeof body.walletAddress === "string"
        ? { walletAddress: body.walletAddress }
        : {}),
      ...(typeof body.title === "string" ? { title: body.title } : {}),
    });

    return NextResponse.json({ success: true, session }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    return toDeploymentsErrorResponse(error);
  }
}
