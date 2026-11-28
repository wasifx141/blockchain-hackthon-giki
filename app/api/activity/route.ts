/**
 * GET /api/activity?deploymentId=&eventName=&limit=
 *
 * List indexed on-chain events for the authenticated user's deployments.
 */

import { NextResponse } from "next/server";

import { toActivityFeedItem } from "@/lib/activity/format-event";
import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import { listContractEventsForUser } from "@/lib/db/contract-events";
import {
  DeploymentsApiError,
  toDeploymentsErrorResponse,
} from "@/lib/db/errors";

function parseLimit(raw: string | null): number | undefined {
  if (!raw?.trim()) return undefined;
  const n = Number(raw.trim());
  if (!Number.isFinite(n) || n < 1) {
    throw new DeploymentsApiError(
      "INVALID_BODY",
      'Query "limit" must be a positive number.',
      400,
      { field: "limit" },
    );
  }
  return Math.floor(n);
}

export async function GET(request: Request) {
  try {
    const user = await requireUserFromRequest(request);
    const { searchParams } = new URL(request.url);

    const deploymentId = searchParams.get("deploymentId")?.trim() || undefined;
    const eventName = searchParams.get("eventName")?.trim() || undefined;
    const limit = parseLimit(searchParams.get("limit"));

    const rows = await listContractEventsForUser({
      userId: user.id,
      ...(deploymentId ? { deploymentId } : {}),
      ...(eventName ? { eventName } : {}),
      ...(limit !== undefined ? { limit } : {}),
    });

    return NextResponse.json({
      success: true,
      activity: rows.map(toActivityFeedItem),
    });
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    return toDeploymentsErrorResponse(error);
  }
}
