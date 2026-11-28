/**
 * Auth configuration — email OTP + server sessions.
 */

export const SESSION_COOKIE_NAME = "ac_session";

/** Default OTP lifetime. */
export const AUTH_CODE_TTL_MS = (() => {
  const minutes = Number(process.env.AUTH_CODE_TTL_MINUTES ?? "10");
  const safe = Number.isFinite(minutes) && minutes > 0 ? minutes : 10;
  return safe * 60 * 1000;
})();

/** Default session lifetime. */
export const AUTH_SESSION_TTL_MS = (() => {
  const days = Number(process.env.AUTH_SESSION_DAYS ?? "30");
  const safe = Number.isFinite(days) && days > 0 ? days : 30;
  return safe * 24 * 60 * 60 * 1000;
})();

/** Max failed verify attempts per code before it is invalidated. */
export const AUTH_CODE_MAX_ATTEMPTS = 5;

/** Minimum gap between request-code calls for the same email. */
export const AUTH_CODE_RESEND_COOLDOWN_MS = 60 * 1000;

/** Max request-code calls per email per rolling window. */
export const AUTH_CODE_RATE_LIMIT_MAX = 5;
export const AUTH_CODE_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export const AUTH_EMAIL_FROM =
  process.env.AUTH_EMAIL_FROM?.trim() || "AvaCore <onboarding@resend.dev>";

export type AuthPurpose = "signup" | "signin" | "recovery";

export const AUTH_PURPOSES: readonly AuthPurpose[] = [
  "signup",
  "signin",
  "recovery",
] as const;

export function isAuthPurpose(value: unknown): value is AuthPurpose {
  return (
    typeof value === "string" &&
    (AUTH_PURPOSES as readonly string[]).includes(value)
  );
}
