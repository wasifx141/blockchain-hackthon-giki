/**
 * POST /api/check-chain
 *
 * Placeholder for the later AI layer: validate whether a chainId is supported
 * by AvaCore. Reads only from lib/chains.ts (single source of truth).
 *
 * Body: { chainId: number }
 * Returns: { supported, message, supportedChains }
 */
import { NextResponse } from "next/server";

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import {
  formatSupportedChainsList,
  getSupportedChain,
  getSupportedChains,
  isSupportedChain,
} from "@/lib/chains";

type CheckChainBody = {
  chainId?: unknown;
};

function supportedChainsPayload() {
  return getSupportedChains().map((chain) => ({
    id: chain.id,
    name: chain.name,
    isTestnet: chain.isTestnet,
    warning: chain.warning,
  }));
}

export async function POST(request: Request) {
  try {
    await requireUserFromRequest(request);
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    throw error;
  }

  let body: CheckChainBody;

  try {
    body = (await request.json()) as CheckChainBody;
  } catch {
    return NextResponse.json(
      {
        supported: false,
        message: "Invalid JSON body. Expected { chainId: number }.",
        supportedChains: supportedChainsPayload(),
      },
      { status: 400 },
    );
  }

  const { chainId } = body;

  if (typeof chainId !== "number" || !Number.isFinite(chainId)) {
    return NextResponse.json(
      {
        supported: false,
        message:
          "Invalid chainId. Provide a finite number, e.g. { \"chainId\": 43113 }.",
        supportedChains: supportedChainsPayload(),
      },
      { status: 400 },
    );
  }

  const normalizedId = Math.trunc(chainId);
  const chains = supportedChainsPayload();

  if (!isSupportedChain(normalizedId)) {
    return NextResponse.json({
      supported: false,
      message: `Chain ID ${normalizedId} is not supported by AvaCore. Supported chains: ${formatSupportedChainsList()}.`,
      supportedChains: chains,
    });
  }

  const chain = getSupportedChain(normalizedId);
  if (!chain) {
    // Defensive: isSupportedChain was true, but keep a safe fallback.
    return NextResponse.json({
      supported: false,
      message: `Chain ID ${normalizedId} is not supported by AvaCore. Supported chains: ${formatSupportedChainsList()}.`,
      supportedChains: chains,
    });
  }

  const message = chain.warning
    ? `${chain.name} (chain ID ${chain.id}) is supported. Warning: ${chain.warning}`
    : `${chain.name} (chain ID ${chain.id}) is supported.`;

  return NextResponse.json({
    supported: true,
    message,
    supportedChains: chains,
  });
}
