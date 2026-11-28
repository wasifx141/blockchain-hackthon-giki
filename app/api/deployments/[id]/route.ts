/**
 * GET    /api/deployments/[id]
 * PATCH  /api/deployments/[id]
 * DELETE /api/deployments/[id]
 *
 * PATCH body: { action: 'archive' | 'unarchive' | 'setStatus', status?: 'active'|'paused', walletAddress? }
 * DELETE body: { walletAddress? }
 */

import { NextResponse } from "next/server";

import {
  deleteDeployment,
  getDeploymentRecord,
  patchDeployment,
} from "@/lib/db/deployments";
import {
  DeploymentsApiError,
  toDeploymentsErrorResponse,
} from "@/lib/db/errors";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!id || typeof id !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        "Missing deployment id.",
        400,
      );
    }
    const record = await getDeploymentRecord(id);
    return NextResponse.json({ success: true, deployment: record });
  } catch (error) {
    return toDeploymentsErrorResponse(error);
  }
}

type PatchBody = {
  action?: unknown;
  status?: unknown;
  walletAddress?: unknown;
};

type DeleteBody = {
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

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!id || typeof id !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        "Missing deployment id.",
        400,
      );
    }

    let body: DeleteBody = {};
    try {
      const text = await request.text();
      if (text.trim()) {
        body = JSON.parse(text) as DeleteBody;
      }
    } catch {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        "Invalid JSON body.",
        400,
      );
    }

    const walletAddress =
      typeof body.walletAddress === "string"
        ? body.walletAddress
        : undefined;

    const result = await deleteDeployment(id, {
      ...(walletAddress ? { walletAddress } : {}),
    });

    return NextResponse.json({ success: true, id: result.id });
  } catch (error) {
    return toDeploymentsErrorResponse(error);
  }
}
