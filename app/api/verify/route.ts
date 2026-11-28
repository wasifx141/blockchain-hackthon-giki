/**
 * POST /api/verify
 *
 * One-click block-explorer source verification for an owned deployment.
 * Body: { deploymentId: string }
 *
 * API keys stay server-side. Idempotent when already verified.
 */

import { NextResponse } from "next/server";

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import {
  getDeploymentRecord,
  updateDeploymentVerification,
} from "@/lib/db/deployments";
import {
  DeploymentsApiError,
  toDeploymentsErrorResponse,
} from "@/lib/db/errors";
import { explorerAddressUrl } from "@/lib/verify/explorers";
import { verifyContractOnExplorer } from "@/lib/verify/verify-contract";
import type { VerifyErrorCode } from "@/lib/verify/types";

/** Polling the explorer can take up to ~90s. */
export const maxDuration = 120;

type PostBody = {
  deploymentId?: unknown;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function httpStatusForVerifyCode(code: VerifyErrorCode): number {
  switch (code) {
    case "MISSING_API_KEY":
      return 503;
    case "UNSUPPORTED_CHAIN":
    case "MISSING_SOURCE":
    case "MISSING_COMPILER":
    case "INVALID_CONSTRUCTOR_ARGS":
      return 400;
    case "ALREADY_VERIFIED":
      return 200;
    case "SUBMIT_FAILED":
    case "POLL_FAILED":
      return 502;
    case "VERIFICATION_FAILED":
      return 422;
    default:
      return 500;
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUserFromRequest(request);

    let body: PostBody;
    try {
      body = (await request.json()) as PostBody;
    } catch {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        "Invalid JSON body.",
        400,
      );
    }

    if (
      typeof body.deploymentId !== "string" ||
      !UUID_RE.test(body.deploymentId.trim())
    ) {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "deploymentId" must be a UUID.',
        400,
        { field: "deploymentId" },
      );
    }

    const deploymentId = body.deploymentId.trim().toLowerCase();
    const record = await getDeploymentRecord(deploymentId, user.id);

    const explorerUrl =
      explorerAddressUrl(record.chainId, record.address) ?? undefined;

    // Idempotent: already verified in our registry → success without re-submit.
    if (record.verified || record.verificationStatus === "verified") {
      const fresh = record.verified
        ? record
        : await updateDeploymentVerification(deploymentId, {
            userId: user.id,
            status: "verified",
            verified: true,
            error: null,
          });
      return NextResponse.json({
        success: true,
        alreadyVerified: true,
        message: "Contract source is already verified on the explorer.",
        explorerUrl,
        deployment: fresh,
      });
    }

    await updateDeploymentVerification(deploymentId, {
      userId: user.id,
      status: "pending",
      verified: false,
      error: null,
    });

    const result = await verifyContractOnExplorer({
      chainId: record.chainId,
      address: record.address,
      contractName: record.contractName,
      source: record.source ?? "",
      abi: record.abi,
      ...(record.compiler ? { compiler: record.compiler } : {}),
      ...(record.constructorArgs
        ? { constructorArgs: record.constructorArgs }
        : {}),
    });

    if (result.ok) {
      const deployment = await updateDeploymentVerification(deploymentId, {
        userId: user.id,
        status: "verified",
        verified: true,
        ...(result.guid ? { guid: result.guid } : {}),
        error: null,
      });
      return NextResponse.json({
        success: true,
        alreadyVerified: result.alreadyVerified,
        message: result.message,
        explorerUrl: result.explorerUrl,
        deployment,
      });
    }

    const deployment = await updateDeploymentVerification(deploymentId, {
      userId: user.id,
      status: "failed",
      verified: false,
      ...(result.guid ? { guid: result.guid } : {}),
      error: result.message,
    });

    return NextResponse.json(
      {
        success: false,
        code: result.code,
        message: result.message,
        ...(result.guid ? { guid: result.guid } : {}),
        ...(explorerUrl ? { explorerUrl } : {}),
        deployment,
      },
      { status: httpStatusForVerifyCode(result.code) },
    );
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    return toDeploymentsErrorResponse(error);
  }
}
