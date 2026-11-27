/**
 * GET    /api/chat/sessions/[id]?walletAddress=
 * DELETE /api/chat/sessions/[id]?walletAddress=
 */

import { NextResponse } from "next/server";

import {
  deleteChatSession,
  getChatSession,
} from "@/lib/db/chat";
import {
  DeploymentsApiError,
  toDeploymentsErrorResponse,
} from "@/lib/db/errors";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const walletAddress = searchParams.get("walletAddress");
    if (!walletAddress) {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Query param "walletAddress" is required.',
        400,
        { field: "walletAddress" },
      );
    }

    const session = await getChatSession({
      sessionId: id,
      walletAddress,
    });
    return NextResponse.json({ success: true, session });
  } catch (error) {
    return toDeploymentsErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const walletAddress = searchParams.get("walletAddress");
    if (!walletAddress) {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Query param "walletAddress" is required.',
        400,
        { field: "walletAddress" },
      );
    }

    await deleteChatSession({
      sessionId: id,
      walletAddress,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return toDeploymentsErrorResponse(error);
  }
}
