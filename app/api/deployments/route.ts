/**
 * GET  /api/deployments?includeArchived=
 * POST /api/deployments
 *
 * Persist / list verified deployments for the authenticated user.
 */

import { NextResponse } from "next/server";

import { indexDeploymentEvents } from "@/lib/activity/index-events";
import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { requireUserFromRequest } from "@/lib/auth/require-user";
import {
  createDeployment,
  listDeployments,
} from "@/lib/db/deployments";
import {
  DeploymentsApiError,
  toDeploymentsErrorResponse,
} from "@/lib/db/errors";
import type { Abi } from "@/lib/pipeline/types";
import { normalizeSimulationModel } from "@/lib/simulation/parse";

function parseIncludeArchived(raw: string | null): boolean {
  if (!raw) {
    return false;
  }
  const v = raw.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

export async function GET(request: Request) {
  try {
    const user = await requireUserFromRequest(request);
    const { searchParams } = new URL(request.url);

    const records = await listDeployments({
      userId: user.id,
      includeArchived: parseIncludeArchived(
        searchParams.get("includeArchived"),
      ),
    });

    return NextResponse.json({
      success: true,
      deployments: records,
    });
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    return toDeploymentsErrorResponse(error);
  }
}

type PostBody = {
  walletAddress?: unknown;
  contractAddress?: unknown;
  contractName?: unknown;
  chainId?: unknown;
  txHash?: unknown;
  abi?: unknown;
  bytecode?: unknown;
  source?: unknown;
  summary?: unknown;
  simulation?: unknown;
  originalDeploymentId?: unknown;
  gasUsed?: unknown;
  effectiveGasPrice?: unknown;
  feeWei?: unknown;
  deployedAt?: unknown;
};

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

    if (typeof body.walletAddress !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "walletAddress" must be a string.',
        400,
        { field: "walletAddress" },
      );
    }
    if (typeof body.contractAddress !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "contractAddress" must be a string.',
        400,
        { field: "contractAddress" },
      );
    }
    if (typeof body.contractName !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "contractName" must be a string.',
        400,
        { field: "contractName" },
      );
    }
    if (typeof body.chainId !== "number") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "chainId" must be a number.',
        400,
        { field: "chainId" },
      );
    }
    if (typeof body.txHash !== "string") {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "txHash" must be a string.',
        400,
        { field: "txHash" },
      );
    }
    if (!Array.isArray(body.abi)) {
      throw new DeploymentsApiError(
        "INVALID_BODY",
        'Field "abi" must be a JSON array.',
        400,
        { field: "abi" },
      );
    }

    const simulation = normalizeSimulationModel(body.simulation);

    const record = await createDeployment({
      userId: user.id,
      walletAddress: body.walletAddress,
      contractAddress: body.contractAddress,
      contractName: body.contractName,
      chainId: body.chainId,
      txHash: body.txHash,
      abi: body.abi as Abi,
      ...(typeof body.bytecode === "string"
        ? { bytecode: body.bytecode }
        : {}),
      ...(typeof body.source === "string" ? { source: body.source } : {}),
      ...(typeof body.summary === "string" ? { summary: body.summary } : {}),
      ...(simulation ? { simulation } : {}),
      ...(typeof body.originalDeploymentId === "string"
        ? { originalDeploymentId: body.originalDeploymentId }
        : {}),
      ...(typeof body.gasUsed === "string" ? { gasUsed: body.gasUsed } : {}),
      ...(typeof body.effectiveGasPrice === "string"
        ? { effectiveGasPrice: body.effectiveGasPrice }
        : {}),
      ...(typeof body.feeWei === "string" ? { feeWei: body.feeWei } : {}),
      ...(typeof body.deployedAt === "number" ||
      typeof body.deployedAt === "string"
        ? { deployedAt: body.deployedAt }
        : {}),
    });

    // Fire-and-forget: index deploy-time events without delaying the 201.
    void indexDeploymentEvents(record.id).catch((error) => {
      console.error("[activity-index] post-deploy", record.id, error);
    });

    return NextResponse.json(
      { success: true, deployment: record },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof AuthError) return toAuthErrorResponse(error);
    return toDeploymentsErrorResponse(error);
  }
}
