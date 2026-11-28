/**
 * Next.js 16 proxy — gate private pages/APIs on session cookie presence.
 * Full session validation happens in requireUser() / workspace layout.
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import {
  isAuthPagePath,
  isProtectedApiPath,
  isProtectedPagePath,
} from "@/lib/auth/protected-paths";

function hasSessionCookie(request: NextRequest): boolean {
  const value = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return Boolean(value && value.length > 0);
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const authed = hasSessionCookie(request);

  if (isProtectedPagePath(pathname) && !authed) {
    const signIn = new URL("/sign-in", request.url);
    const next = `${pathname}${request.nextUrl.search}`;
    if (next && next !== "/") {
      signIn.searchParams.set("next", next);
    }
    return NextResponse.redirect(signIn);
  }

  if (isProtectedApiPath(pathname) && !authed) {
    return NextResponse.json(
      {
        success: false,
        code: "UNAUTHORIZED",
        message: "Sign in to continue.",
      },
      { status: 401 },
    );
  }

  // Signed-in users hitting auth pages go to the app.
  if (isAuthPagePath(pathname) && authed) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/chat/:path*",
    "/deploy/:path*",
    "/deployments/:path*",
    "/simulate/:path*",
    "/convert/:path*",
    "/verify/:path*",
    "/settings/:path*",
    "/sign-in",
    "/sign-up",
    "/recover",
    "/api/chat/:path*",
    "/api/deployments/:path*",
    "/api/mcp/keys",
    "/api/mcp/keys/:path*",
    "/api/compile",
    "/api/convert",
    "/api/convert/:path*",
    "/api/check-chain",
    "/api/verify",
  ],
};
