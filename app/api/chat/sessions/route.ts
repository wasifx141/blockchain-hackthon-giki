/**
 * GET  /api/chat/sessions?walletAddress=
 * POST /api/chat/sessions  { walletAddress, title? }
 */

import { NextResponse } from "next/server";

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

    const sessions = await listChatSessions({ walletAddress });
    return NextResponse.json({ success: true, sessions });
  } catch (error) {
    return toDeploymentsErrorResponse(error);
  }
}

type PostBody = {
  walletAddress?: unknown;
  title?: unknown;
};

export async function POST(request: Request) {
  try {
    let body: PostBody;
    try {
      body = (await request.json()) as PostBody;
    } catch {
      throw new DeploymentsApiError("INVALID_BODY", "Invalid JSON body.", 400);
    }

    if (typeof body.walletAddress !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "walletAddress" must be a string.',
        400,
        { field: "walletAddress" },
      );
    }

    const session = await createChatSession({
      walletAddress: body.walletAddress,
      ...(typeof body.title === "string" ? { title: body.title } : {}),
    });

    return NextResponse.json({ success: true, session }, { status: 201 });
  } catch (error) {
    return toDeploymentsErrorResponse(error);
  }
}
