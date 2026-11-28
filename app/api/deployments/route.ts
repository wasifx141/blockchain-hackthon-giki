/**
 * GET  /api/deployments?walletAddress=&includeArchived=
 * POST /api/deployments
 *
 * Persist / list verified deployments (Phase 7 — Neon + Prisma).
 */

import { NextResponse } from "next/server";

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

    const records = await listDeployments({
      walletAddress,
      includeArchived: parseIncludeArchived(
        searchParams.get("includeArchived"),
      ),
    });

    return NextResponse.json({
      success: true,
      deployments: records,
    });
  } catch (error) {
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

    return NextResponse.json(
      { success: true, deployment: record },
      { status: 201 },
    );
  } catch (error) {
    return toDeploymentsErrorResponse(error);
  }
}
