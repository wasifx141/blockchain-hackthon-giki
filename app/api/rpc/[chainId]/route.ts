/**
 * POST /api/rpc/:chainId
 *
 * Same-origin JSON-RPC proxy. The browser never talks to public Fuji
 * endpoints directly, so one rate-limited host cannot fail the deploy.
 */

import { NextResponse } from "next/server";

import { forwardRpc } from "@/lib/rpc/forward";

type RouteContext = {
  params: Promise<{ chainId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { chainId: raw } = await context.params;
  const chainId = Number(raw);
  if (!Number.isInteger(chainId)) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid chain id." },
      },
      { status: 400 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Invalid JSON." },
      },
      { status: 400 },
    );
  }

  const result = await forwardRpc(chainId, payload);
  return new NextResponse(result.body, {
    status: result.status,
    headers: { "content-type": "application/json" },
  });
}
