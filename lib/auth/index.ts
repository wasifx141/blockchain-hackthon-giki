/**
 * Public auth surface for the rest of the app.
 */

export {
  AUTH_CODE_TTL_MS,
  AUTH_SESSION_TTL_MS,
  SESSION_COOKIE_NAME,
  type AuthPurpose,
  isAuthPurpose,
} from "@/lib/auth/constants";
export { AuthError, toAuthErrorResponse } from "@/lib/auth/errors";
export {
  requireUser,
  requireUserFromRequest,
  type AuthenticatedUser,
} from "@/lib/auth/require-user";
export {
  getSession,
  getSessionFromRequest,
  type AuthUser,
  type SessionPayload,
} from "@/lib/auth/session";
export {
  isAuthPagePath,
  isProtectedApiPath,
  isProtectedPagePath,
  isProtectedPath,
} from "@/lib/auth/protected-paths";
