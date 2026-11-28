/**
 * Path classification for proxy + docs. Keep in sync with route tree.
 */

const PROTECTED_PAGE_PREFIXES = [
  "/dashboard",
  "/chat",
  "/deploy",
  "/deployments",
  "/activity",
  "/simulate",
  "/convert",
  "/verify",
  "/settings",
] as const;

const PROTECTED_API_PREFIXES = [
  "/api/auth/wallet",
  "/api/chat",
  "/api/deployments",
  "/api/activity",
  "/api/mcp/keys",
  "/api/compile",
  "/api/convert",
  "/api/check-chain",
  "/api/verify",
] as const;

const AUTH_PAGE_PREFIXES = ["/sign-in", "/sign-up", "/recover"] as const;

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isProtectedPagePath(pathname: string): boolean {
  return matchesPrefix(pathname, PROTECTED_PAGE_PREFIXES);
}

export function isProtectedApiPath(pathname: string): boolean {
  return matchesPrefix(pathname, PROTECTED_API_PREFIXES);
}

export function isAuthPagePath(pathname: string): boolean {
  return matchesPrefix(pathname, AUTH_PAGE_PREFIXES);
}

export function isProtectedPath(pathname: string): boolean {
  return isProtectedPagePath(pathname) || isProtectedApiPath(pathname);
}
