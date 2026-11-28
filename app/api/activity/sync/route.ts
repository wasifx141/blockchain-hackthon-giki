/**
 * POST /api/activity/sync
 * Body: { deploymentId?: string }
 *
 * Index on-chain events for one owned deployment, or all of the user's
 * active deployments when deploymentId is omitted.
 */

import { NextResponse } from "next/server";

import {
  indexAllUserDeployments,
  indexOwnedDeploymentEvents,
} from "@/lib/activity/index-events";
import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import {
  DeploymentsApiError,
  toDeploymentsErrorResponse,
} from "@/lib/db/errors";

type SyncBody = {
  deploymentId?: unknown;
};

export async function POST(request: Request) {
  try {
    const user = await requireUserFromRequest(request);

    let body: SyncBody = {};
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        body = (await request.json()) as SyncBody;
      } catch {
        throw new DeploymentsApiError(
          "INVALID_BODY",
          "Invalid JSON body.",
          400,
        );
      }
    }

    if (body.deploymentId !== undefined && typeof body.deploymentId !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "deploymentId" must be a string when provided.',
        400,
        { field: "deploymentId" },
      );
    }

    const deploymentId = body.deploymentId?.trim();

    if (deploymentId) {
      const result = await indexOwnedDeploymentEvents(deploymentId, user.id);
      return NextResponse.json({
        success: true,
        results: [result],
        indexed: result.indexed,
      });
    }

    const results = await indexAllUserDeployments(user.id);
    const indexed = results.reduce((sum, row) => sum + row.indexed, 0);

    return NextResponse.json({
      success: true,
      results,
      indexed,
    });
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    return toDeploymentsErrorResponse(error);
  }
}
