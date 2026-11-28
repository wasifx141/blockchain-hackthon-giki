/**
 * GET    /api/chat/sessions/[id]
 * DELETE /api/chat/sessions/[id]
 *
 * Scoped to the authenticated user.
 */

import { NextResponse } from "next/server";

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import {
  deleteChatSession,
  getChatSession,
} from "@/lib/db/chat";
import { toDeploymentsErrorResponse } from "@/lib/db/errors";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireUserFromRequest(request);
    const { id } = await context.params;
    const session = await getChatSession({
      sessionId: id,
      userId: user.id,
    });
    return NextResponse.json({ success: true, session });
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    return toDeploymentsErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const user = await requireUserFromRequest(request);
    const { id } = await context.params;
    await deleteChatSession({
      sessionId: id,
      userId: user.id,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    return toDeploymentsErrorResponse(error);
  }
}
