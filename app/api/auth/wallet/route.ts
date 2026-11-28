/**
 * PATCH /api/auth/wallet — link the customer's deploy wallet address.
 * DELETE /api/auth/wallet — clear the linked wallet.
 */

import { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
import { handleLinkWallet, handleUnlinkWallet } from "@/lib/auth/service";
import { DatabaseConfigError } from "@/lib/db";

export async function PATCH(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new AuthError("INVALID_BODY", "Body must be JSON.", 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new AuthError("INVALID_BODY", "Body must be a JSON object.", 400);
    }
    return await handleLinkWallet(request, body as { address?: unknown });
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return toAuthErrorResponse(
        new AuthError("MISCONFIGURED", error.message, 503),
      );
    }
    return toAuthErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    return await handleUnlinkWallet(request);
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return toAuthErrorResponse(
        new AuthError("MISCONFIGURED", error.message, 503),
      );
    }
    return toAuthErrorResponse(error);
  }
}
