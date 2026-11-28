/**
 * Browser helpers for email OTP auth.
 */

import type { AuthPurpose } from "@/lib/auth/constants";

export type AuthUser = {
  id: string;
  email: string;
  linkedWalletAddress: string | null;
};

function parseAuthUser(
  userRaw: unknown,
  responseStatus: number,
): { ok: true; user: AuthUser } | { ok: false; error: AuthApiError } {
  if (!userRaw || typeof userRaw !== "object" || Array.isArray(userRaw)) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Unexpected auth response.",
        status: responseStatus,
      },
    };
  }
  const user = userRaw as Record<string, unknown>;
  if (typeof user.id !== "string" || typeof user.email !== "string") {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Unexpected auth response.",
        status: responseStatus,
      },
    };
  }
  return {
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      linkedWalletAddress:
        typeof user.linkedWalletAddress === "string"
          ? user.linkedWalletAddress
          : null,
    },
  };
}

export type AuthApiError = {
  code: string;
  message: string;
  status: number;
};

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const body = (await response.json()) as unknown;
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch {
    // fall through
  }
  return {};
}

function toError(
  response: Response,
  body: Record<string, unknown>,
  fallback: string,
): AuthApiError {
  return {
    code: typeof body.code === "string" ? body.code : "ERROR",
    message:
      typeof body.message === "string" && body.message.trim()
        ? body.message
        : fallback,
    status: response.status,
  };
}

export async function requestAuthCode(input: {
  email: string;
  purpose: AuthPurpose;
}): Promise<
  | { ok: true; email: string; expiresInSeconds: number }
  | { ok: false; error: AuthApiError }
> {
  try {
    const response = await fetch("/api/auth/request-code", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(input),
    });
    const body = await readJson(response);
    if (!response.ok || body.success !== true) {
      return {
        ok: false,
        error: toError(response, body, "Could not send verification code."),
      };
    }
    return {
      ok: true,
      email: typeof body.email === "string" ? body.email : input.email,
      expiresInSeconds:
        typeof body.expiresInSeconds === "number"
          ? body.expiresInSeconds
          : 600,
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Could not reach AvaCore. Check your connection.",
        status: 0,
      },
    };
  }
}

export async function verifyAuthCode(input: {
  email: string;
  code: string;
  purpose: AuthPurpose;
}): Promise<{ ok: true; user: AuthUser } | { ok: false; error: AuthApiError }> {
  try {
    const response = await fetch("/api/auth/verify-code", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(input),
    });
    const body = await readJson(response);
    if (!response.ok || body.success !== true) {
      return {
        ok: false,
        error: toError(response, body, "Could not verify that code."),
      };
    }
    const parsed = parseAuthUser(body.user, response.status);
    if (!parsed.ok) return parsed;
    return { ok: true, user: parsed.user };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Could not reach AvaCore. Check your connection.",
        status: 0,
      },
    };
  }
}

export async function fetchAuthMe(): Promise<
  { ok: true; user: AuthUser } | { ok: false; error: AuthApiError }
> {
  try {
    const response = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    const body = await readJson(response);
    if (!response.ok || body.success !== true) {
      return {
        ok: false,
        error: toError(response, body, "Not signed in."),
      };
    }
    const parsed = parseAuthUser(body.user, response.status);
    if (!parsed.ok) return parsed;
    return { ok: true, user: parsed.user };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Could not reach AvaCore. Check your connection.",
        status: 0,
      },
    };
  }
}

export async function linkWalletAddress(
  address: string,
): Promise<{ ok: true; user: AuthUser } | { ok: false; error: AuthApiError }> {
  try {
    const response = await fetch("/api/auth/wallet", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ address }),
    });
    const body = await readJson(response);
    if (!response.ok || body.success !== true) {
      return {
        ok: false,
        error: toError(response, body, "Could not save linked wallet."),
      };
    }
    const parsed = parseAuthUser(body.user, response.status);
    if (!parsed.ok) return parsed;
    return { ok: true, user: parsed.user };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Could not reach AvaCore. Check your connection.",
        status: 0,
      },
    };
  }
}

export async function unlinkWalletAddress(): Promise<
  { ok: true; user: AuthUser } | { ok: false; error: AuthApiError }
> {
  try {
    const response = await fetch("/api/auth/wallet", {
      method: "DELETE",
      credentials: "same-origin",
    });
    const body = await readJson(response);
    if (!response.ok || body.success !== true) {
      return {
        ok: false,
        error: toError(response, body, "Could not unlink wallet."),
      };
    }
    const parsed = parseAuthUser(body.user, response.status);
    if (!parsed.ok) return parsed;
    return { ok: true, user: parsed.user };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Could not reach AvaCore. Check your connection.",
        status: 0,
      },
    };
  }
}

export async function logoutAuth(): Promise<
  { ok: true } | { ok: false; error: AuthApiError }
> {
  try {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
    if (!response.ok) {
      const body = await readJson(response);
      return {
        ok: false,
        error: toError(response, body, "Could not sign out."),
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Could not reach AvaCore. Check your connection.",
        status: 0,
      },
    };
  }
}
