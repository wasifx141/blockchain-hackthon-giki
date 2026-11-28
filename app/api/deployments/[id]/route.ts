/**
 * GET    /api/deployments/[id]
 * PATCH  /api/deployments/[id]
 * DELETE /api/deployments/[id]
 *
 * Scoped to the authenticated user.
 * PATCH body: { action: 'archive' | 'unarchive' | 'setStatus', status?: 'active'|'paused' }
 */

import { NextResponse } from "next/server";

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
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

function mapRouteError(error: unknown) {
  if (error instanceof AuthError) return toAuthErrorResponse(error);
  return toDeploymentsErrorResponse(error);
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireUserFromRequest(request);
    const { id } = await context.params;
    if (!id || typeof id !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        "Missing deployment id.",
        400,
      );
    }
    const record = await getDeploymentRecord(id, user.id);
    return NextResponse.json({ success: true, deployment: record });
  } catch (error) {
    return mapRouteError(error);
  }
}

type PatchBody = {
  action?: unknown;
  status?: unknown;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUserFromRequest(request);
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
        userId: user.id,
      });
    } else if (body.action === "archive") {
      record = await patchDeployment(id, {
        action: "archive",
        userId: user.id,
      });
    } else {
      record = await patchDeployment(id, {
        action: "unarchive",
        userId: user.id,
      });
    }

    return NextResponse.json({ success: true, deployment: record });
  } catch (error) {
    return mapRouteError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const user = await requireUserFromRequest(request);
    const { id } = await context.params;
    if (!id || typeof id !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        "Missing deployment id.",
        400,
      );
    }

    // Body is optional; ownership comes from the session.
    try {
      const text = await request.text();
      if (text.trim()) {
        JSON.parse(text);
      }
    } catch {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        "Invalid JSON body.",
        400,
      );
    }

    const result = await deleteDeployment(id, { userId: user.id });
    return NextResponse.json({ success: true, id: result.id });
  } catch (error) {
    return mapRouteError(error);
  }
}
