/**
 * PATCH /api/deployments/[id]
 *
 * Body: { action: 'archive' | 'unarchive' | 'setStatus', status?: 'active'|'paused', walletAddress? }
 */

import { NextResponse } from "next/server";

import { patchDeployment } from "@/lib/db/deployments";
import {
  DeploymentsApiError,
  toDeploymentsErrorResponse,
} from "@/lib/db/errors";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type PatchBody = {
  action?: unknown;
  status?: unknown;
  walletAddress?: unknown;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!id || typeof id !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        "Missing deployment id.",
        400,
      );
    }

    let body: PatchBody;
    try {
      body = (await request.json()) as PatchBody;
    } catch {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        "Invalid JSON body.",
        400,
      );
    }

    if (
      body.action !== "archive" &&
      body.action !== "unarchive" &&
      body.action !== "setStatus"
    ) {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "action" must be "archive", "unarchive", or "setStatus".',
        400,
        { field: "action" },
      );
    }

    const walletAddress =
      typeof body.walletAddress === "string"
        ? body.walletAddress
        : undefined;

    let record;
    if (body.action === "setStatus") {
      if (body.status !== "active" && body.status !== "paused") {
        throw new DeploymentsApiError(
          "INVALID_BODY",
          'setStatus requires status "active" or "paused".',
          400,
          { field: "status" },
        );
      }
      record = await patchDeployment(id, {
        action: "setStatus",
        status: body.status,
        ...(walletAddress ? { walletAddress } : {}),
      });
    } else if (body.action === "archive") {
      record = await patchDeployment(id, {
        action: "archive",
        ...(walletAddress ? { walletAddress } : {}),
      });
    } else {
      record = await patchDeployment(id, {
        action: "unarchive",
        ...(walletAddress ? { walletAddress } : {}),
      });
    }

    return NextResponse.json({ success: true, deployment: record });
  } catch (error) {
    return toDeploymentsErrorResponse(error);
  }
}
